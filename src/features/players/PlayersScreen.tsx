import { useRef, useState, type FormEvent } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  addPlayerToGroup,
  createGroup,
  deleteGroup,
  removeFromGroup,
  renameGroup,
  reorderGroup,
  selectGroup,
  setPlaying,
  shuffleGroup,
  useRoster,
  type RosterEntry,
} from '../../db/players';
import { Button, Screen, Toggle, TopBar } from '../../components/ui';
import { textOn } from './colors';

const ERRORS = {
  empty: 'اكتب اسماً أولاً',
  duplicate: 'هذا الاسم موجود في المجموعة',
  tooLong: 'الاسم طويل جداً',
} as const;

export function PlayersScreen() {
  const roster = useRoster();
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  if (!roster) return <Screen>…</Screen>;
  const { group, groups, entries, playing } = roster;

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    // Uncontrolled field: clear at once so fast typists can enter the next name while this one is saved.
    const input = inputRef.current;
    if (!input) return;
    const typed = input.value;
    input.value = '';
    input.focus();
    setError(null);
    const r = await addPlayerToGroup(group.id, typed);
    if (!r.ok) {
      setError(ERRORS[r.reason]);
      if (input.value === '') input.value = typed;
    }
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = entries.map((x) => x.id);
    void reorderGroup(group.id, arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  }

  async function onNewGroup() {
    const n = window.prompt('اسم المجموعة الجديدة', '');
    if (n !== null && n.trim()) await createGroup(n);
  }

  async function onRename() {
    const n = window.prompt('اسم المجموعة', group.name);
    if (n !== null) await renameGroup(group.id, n);
  }

  async function onDelete() {
    if (window.confirm(`حذف مجموعة «${group.name}»؟ (اللاعبون والنقاط يبقون محفوظين)`))
      await deleteGroup(group.id);
  }

  return (
    <Screen>
      <TopBar title="اللاعبون" />

      <nav aria-label="المجموعات" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => void selectGroup(g.id)}
            aria-pressed={g.id === group.id}
            className={`min-h-11 shrink-0 rounded-full px-4 ${g.id === group.id ? 'bg-accent font-bold text-black' : 'bg-surface-2'}`}
          >
            {g.name}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void onNewGroup()}
          className="min-h-11 shrink-0 rounded-full border border-dashed border-muted px-4"
        >
          + مجموعة جديدة
        </button>
      </nav>

      <div className="flex gap-2 text-sm">
        <button type="button" className="text-muted underline" onClick={() => void onRename()}>
          تغيير الاسم
        </button>
        {groups.length > 1 && (
          <button type="button" className="text-muted underline" onClick={() => void onDelete()}>
            حذف المجموعة
          </button>
        )}
      </div>

      <form onSubmit={(e) => void onAdd(e)} className="flex gap-2">
        <input
          ref={inputRef}
          defaultValue=""
          onChange={() => setError(null)}
          enterKeyHint="next"
          autoComplete="off"
          autoCorrect="off"
          placeholder="اسم اللاعب ثم Enter"
          aria-label="اسم اللاعب"
          className="min-h-14 min-w-0 flex-1 rounded-2xl bg-surface px-4 text-lg outline-none focus:ring-2 focus:ring-accent"
        />
        <Button type="submit" aria-label="إضافة">
          +
        </Button>
      </form>
      {error && (
        <p role="alert" className="-mt-2 text-amber-400">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between">
        <p className="text-muted" data-testid="playing-count">
          يلعب {playing.length} من {entries.length}
        </p>
        <Button
          variant="secondary"
          className="min-h-11! text-base"
          onClick={() => void shuffleGroup(group.id)}
          disabled={entries.length < 2}
        >
          ترتيب عشوائي
        </Button>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={entries.map((e) => e.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2" aria-label="ترتيب الجلوس">
            {entries.map((p, i) => (
              <PlayerRow key={p.id} p={p} index={i} groupId={group.id} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>

      {entries.length === 0 && <p className="text-center text-muted">أضف أسماء اللاعبين بالحقل في الأعلى.</p>}
    </Screen>
  );
}

function PlayerRow({ p, index, groupId }: { p: RosterEntry; index: number; groupId: string }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({
      id: p.id,
    });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-2 ${isDragging ? 'z-10 shadow-2xl ring-2 ring-accent' : ''} ${p.playing ? '' : 'opacity-50'}`}
      data-testid="player-row"
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`اسحب لتغيير ترتيب ${p.name}`}
        className="grid size-11 touch-none place-items-center text-xl text-muted"
      >
        ⋮⋮
      </button>
      <span
        className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold"
        style={{ background: p.color, color: textOn(p.color) }}
        aria-hidden
      >
        {index + 1}
      </span>
      <span className="flex-1 truncate text-lg">{p.name}</span>
      <Toggle
        checked={p.playing}
        onChange={(v) => void setPlaying(groupId, p.id, v)}
        label={`${p.name} يلعب اليوم`}
      />
      <button
        type="button"
        aria-label={`إزالة ${p.name}`}
        onClick={() => void removeFromGroup(groupId, p.id)}
        className="grid size-11 place-items-center text-xl text-muted"
      >
        ×
      </button>
    </li>
  );
}

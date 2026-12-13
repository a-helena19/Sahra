import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BiText } from './BiText';

describe('BiText', () => {
  it('renders Arabic RTL and German LTR with correct lang', () => {
    render(<BiText ar="قهوة" de="Kaffee" />);
    const ar = screen.getByText('قهوة');
    const de = screen.getByText('Kaffee');
    expect(ar).toHaveAttribute('dir', 'rtl');
    expect(ar).toHaveAttribute('lang', 'ar');
    expect(de).toHaveAttribute('dir', 'ltr');
    expect(de).toHaveAttribute('lang', 'de');
  });
  it('puts Arabic before German', () => {
    const { container } = render(<BiText ar="قهوة" de="Kaffee" />);
    const spans = container.querySelectorAll('span');
    expect(spans[0]).toHaveTextContent('قهوة');
    expect(spans[1]).toHaveTextContent('Kaffee');
  });
});

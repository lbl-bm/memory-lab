export function total(rows) {
  return rows.reduce((sum, row) => sum + row.units * row.cents, 0);
}

export function estimate(grid, terms) {
  const rows = grid.copy();
  const amount = total(rows);
  const rate = amount >= terms.minimum ? terms.discount : 0;
  const due = Math.round(amount * (100 - rate) / 100);
  const render = currency => {
    const cents = Math.round(due * terms.exchange[currency]);
    return currency + ' ' + (cents / 100).toFixed(2);
  };
  const offer = {
    book: grid.book,
    revision: grid.revision,
    rows, rate, render
  };
  return {
    offer,
    present(currency) {
      grid.report('应付 ' + render(currency) + ' · 优惠 ' + rate + '%');
    }
  };
}

export {setup, action, back, assertBaseline, peer} from '../public/scenario.mjs';

export function subject(role) {
  const table=globalThis.lab.services().get('receipts');
  const state=table.context[0];
  const rows=state.aoData;
  if (rows.length!==(role==='opened'?12:8)) throw Error('Wrong number of receipts');
  for (const [i,row] of rows.entries()) {
    const key=row._aData.receipt;
    if (row.idx!==i || row.nTr.id!==key || state.aIds[key]!==row || table.row('#'+key).data()!==row._aData)
      throw Error('Invalid lookup for an active receipt');
  }
  const item=rows[role==='opened'?8:0];
  if (!item.nTr.isConnected || item._aData.name!=='量杯' ||
      item._aData.status!==(role==='opened'?'预览':'待复核')) throw Error('Unexpected active record');
  return item;
}

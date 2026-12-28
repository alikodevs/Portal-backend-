import { test, expect } from 'bun:test';
import { clientNextAction } from '../src/lib/clientNextAction';
const now = Date.parse('2026-11-03T11:00:00Z');
test('overdue client task takes priority over invoice', () => {
  expect(clientNextAction([{id:'t',title:'Passport',status:'open',due_date:'2026-11-02'}],[{id:'i',status:'DUE',due_date:'2026-11-03'}],[],true,now).title).toBe('Passport');
});
test('invoice due within three days takes priority over appointment', () => {
  expect(clientNextAction([],[{id:'i',status:'DUE',due_date:'2026-11-06T11:00:00Z'}],[{id:'a',status:'BOOKED',date_time:'2026-11-04'}],true,now).href).toBe('/client/billing');
});
test('prospect starts intake', () => { expect(clientNextAction([],[],[],false,now).href).toBe('/client/get-started'); });
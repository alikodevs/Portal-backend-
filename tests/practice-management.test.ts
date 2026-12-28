import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  enabledPracticeTypes,
  practiceMatters,
  practiceCounts,
} from '../src/lib/practiceManagement.ts';

const family = { id: 'f', key: 'family', enabled: true };
const immigration = { id: 'i', key: 'immigration', enabled: true };
const types = [
  { id: 'divorce', practice_area_id: 'f', enabled: true },
  { id: 'i485', practice_area_id: 'i', enabled: true },
];
const matters = [
  { id: '1', matter_type_id: 'divorce', case_type: 'NOT_SURE', client_id: 'a', stage: 'INTAKE' },
  { id: '2', matter_type_id: 'divorce', case_type: 'NOT_SURE', client_id: 'a', stage: 'CLOSED' },
  { id: '3', matter_type_id: 'i485', case_type: 'GREEN_CARD', client_id: 'b', stage: 'INTAKE' },
  { id: '4', matter_type_id: null, case_type: 'ASYLUM', client_id: 'c', stage: 'FILED' },
];

test('enabled family exposes its configured matter types', () => {
  assert.deepEqual(
    enabledPracticeTypes(family, types).map((t) => t.id),
    ['divorce']
  );
});

test('disabled practice offers no new case types without losing existing cases', () => {
  assert.deepEqual(enabledPracticeTypes({ ...family, enabled: false }, types), []);
  assert.equal(practiceMatters(matters, { ...family, enabled: false }, types).length, 2);
});

test('practice KPI totals equal filtered cases and distinct linked clients', () => {
  assert.deepEqual(practiceCounts(practiceMatters(matters, family, types)), {
    total: 2,
    active: 1,
    closed: 1,
    clients: 1,
  });
});

test('legacy immigration included but configured family never leaks into immigration', () => {
  assert.deepEqual(
    practiceMatters(matters, immigration, types).map((m) => m.id),
    ['3', '4']
  );
});


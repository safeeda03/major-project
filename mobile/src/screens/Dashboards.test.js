import React from 'react';
import { Text } from 'react-native';
import { act, create } from 'react-test-renderer';
import WorkerDashboard from './WorkerDashboard';
import SupervisorDashboard from './SupervisorDashboard';
import ParentDashboard from './ParentDashboard';
import { API } from '../services/api';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('../services/api', () => ({ API: { dashboard: jest.fn() } }));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

test.each([
  [WorkerDashboard, 'Demo follow-up'],
  [SupervisorDashboard, 'Demo centre'],
  [ParentDashboard, 'Linked child'],
])('dashboard renders scoped API data for %p', async (Screen, expected) => {
  API.dashboard.mockResolvedValueOnce({
    centres: [{ id: 'TEST', name: 'Demo centre', registered: 1, present: 1 }],
    child: { name: 'Linked child', dob: '2024-01-01', beneficiary_id: 'BEN001' },
    today: '2026-12-29', schedule: [{ id: '1', due: '2026-12-28', vaccine: 'Demo follow-up' }],
  });
  let view;
  await act(async () => { view = create(<Screen navigation={{}} />); });
  expect(view.root.findAllByType(Text).map(node => node.props.children).flat().join(' ')).toContain(expected);
  act(() => view.unmount());
});

test('unlinked parent sees no placeholder child', async () => {
  API.dashboard.mockResolvedValueOnce({ child: null });
  let view;
  await act(async () => { view = create(<ParentDashboard />); });
  expect(view.root.findAllByType(Text).map(node => node.props.children).flat().join(' ')).toContain('No linked child');
  act(() => view.unmount());
});

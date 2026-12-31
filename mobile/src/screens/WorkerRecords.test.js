import React from 'react';
import { Alert, Text, TextInput, TouchableOpacity } from 'react-native';
import { act, create } from 'react-test-renderer';
import { API } from '../services/api';
import Attendance from './AttendanceScreen';
import Vaccination from './VaccinationScreen';
import Review from './BeneficiaryReview';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'worker' } }) }));
jest.mock('../services/api', () => ({
  API: {
    ai: { getRisk: jest.fn() },
    beneficiaries: { getAll: jest.fn() },
    attendance: { daily: jest.fn(), saveDaily: jest.fn() },
    vaccination: { getAll: jest.fn(), setCompleted: jest.fn() },
    maternal: { getByBeneficiary: jest.fn(), update: jest.fn(), delete: jest.fn() },
  },
}));

let view;
beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  act(() => view.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

async function render(Screen, params = {}) {
  await act(async () => { view = create(<Screen route={{ params }} />); });
}
async function press(label) {
  const button = view.root.findAllByType(TouchableOpacity).find(node =>
    node.props.accessibilityLabel === label ||
    node.findAllByType(Text).some(text => [].concat(text.props.children).join('').startsWith(label)));
  expect(button).toBeDefined();
  expect(button.props.disabled).toBeFalsy();
  await act(async () => { await button.props.onPress(); });
}

test('bulk roster retries only selected rows on the chosen date', async () => {
  API.attendance.daily.mockResolvedValue(['A','B','C'].map(beneficiary_id => ({ beneficiary_id })));
  API.attendance.saveDaily.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  await render(Attendance);
  act(() => view.root.findByProps({ placeholder: 'YYYY-MM-DD' }).props.onChangeText('2025-02-01'));
  await press('Open bulk');
  expect(API.attendance.daily).toHaveBeenLastCalledWith('2025-02-01');
  await press('A present');
  await press('B absent');
  await press('C present');
  await press('C present');
  await press('Save selected (2)');
  await press('Save selected (2)');
  expect(API.attendance.saveDaily).toHaveBeenLastCalledWith('2025-02-01', [
    { beneficiary_id: 'A', status: 'present', absence_reason: '' },
    { beneficiary_id: 'B', status: 'absent', absence_reason: '' },
  ]);
  expect(JSON.stringify(view.toJSON())).toContain('Save selected (0)');
});

test('schedule matches child history and follow-ups can be completed and reopened', async () => {
  API.beneficiaries.getAll.mockResolvedValue([{ beneficiary_id: 'A', dob: '2024-01-01' }]);
  const dose = { _id: 'dose', beneficiary_id: 'A', vaccine: 'BCG', date: '2024-01-02', next_due_date: '2024-02-12' };
  API.vaccination.getAll.mockResolvedValueOnce([dose]).mockResolvedValueOnce([{ ...dose, completed: true }]).mockResolvedValue([dose]);
  await render(Vaccination, { beneficiaryId: 'A' });
  await press('Show age-based');
  expect(JSON.stringify(view.toJSON())).toContain('Recorded 2024-01-02');
  expect(JSON.stringify(view.toJSON())).toContain('2024-03-11');
  await press('Mark complete');
  await press('Reopen');
  expect(API.vaccination.setCompleted.mock.calls).toEqual([['dose', true], ['dose', false]]);
});

test('edit a partial maternal visit and require confirmation before deleting it', async () => {
  API.ai.getRisk.mockResolvedValue({ factors: [] });
  API.maternal.getByBeneficiary.mockResolvedValue([{ _id: 'visit', weight: 52, date: '2025-01-01' }]);
  await render(Review, { beneficiaryId: 'M', name: 'Test', type: 'pregnant_woman' });
  await press('Edit checkup');
  const input = view.root.findAllByType(TextInput)[0];
  expect(input.props.value).toBe('52');
  act(() => input.props.onChangeText('54'));
  await press('Update checkup');
  expect(API.maternal.update).toHaveBeenCalledWith('visit', expect.objectContaining({ weight: '54' }));
  await press('Delete checkup');
  expect(API.maternal.delete).not.toHaveBeenCalled();
  API.maternal.getByBeneficiary.mockResolvedValue([]);
  await act(async () => { await Alert.alert.mock.calls.at(-1)[2][1].onPress(); });
  expect(API.maternal.delete).toHaveBeenCalledWith('visit');
  expect(JSON.stringify(view.toJSON())).not.toContain('2025-01-01');
});

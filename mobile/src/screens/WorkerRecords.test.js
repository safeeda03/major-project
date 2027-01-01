import React from 'react';
import { Alert, Text, TextInput, TouchableOpacity } from 'react-native';
import { act, create } from 'react-test-renderer';
import { API } from '../services/api';
import Attendance from './AttendanceScreen';
import Vaccination from './VaccinationScreen';
import Review from './BeneficiaryReview';
import { Apply, Applications, PersonalProfile } from './OtherBeneficiary';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'worker' } }) }));
jest.mock('../services/api', () => ({
  API: {
    auth: { care: jest.fn(), followUp: jest.fn(), apply: jest.fn(), profile: jest.fn(), saveProfile: jest.fn(), applications: jest.fn(), approve: jest.fn() },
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

test('other beneficiary profile edits exclude approval and centre fields', async () => {
  const data = { name: 'Test', phone: '9000000004', category: 'Teenager', centreId: 'C1', approvalStatus: 'approved' };
  API.auth.profile.mockResolvedValue(data);
  API.auth.saveProfile.mockResolvedValue({ ...data, profileComplete: true, category: 'Other' });
  API.auth.care.mockResolvedValue({ messages: [{ _id: 'm', message: 'Personal reminder', read: false }],
    history: [{ _id: 'v', date: '2026-01-01', notes: 'Demo checkup' }] });
  await render(PersonalProfile);
  await press('Other');
  await press('Save profile');
  const payload = API.auth.saveProfile.mock.calls[0][0];
  expect(payload.category).toBe('Other');
  expect(payload.centreId).toBeUndefined();
  expect(payload.approvalStatus).toBeUndefined();
  expect(JSON.stringify(view.toJSON())).toContain('Personal reminder');
  expect(JSON.stringify(view.toJSON())).toContain('Demo checkup');
});

test('elderly dashboard compares readings, filters messages and requests a home visit', async () => {
  API.auth.profile.mockResolvedValue({ name: 'Test', category: 'Elderly person', profileComplete: true });
  const data = { messages: [{ _id: 'm', worker: 'Worker', message: 'Earlier notice', read: true }],
    history: [{ _id: 'v', date: '2026-01-01', weight: 55 }, { _id: 'u', date: '2025-12-01', weight: 53 }] };
  API.auth.care.mockResolvedValueOnce(data).mockResolvedValue({ ...data, followUp: { topic: 'Home visit' } });
  await render(PersonalProfile);
  expect(JSON.stringify(view.toJSON())).toContain('+2 since');
  await press('Unread only');
  expect(JSON.stringify(view.toJSON())).not.toContain('Earlier notice');
  await press('Send request');
  expect(API.auth.followUp).toHaveBeenCalledWith('Home visit');
  expect(JSON.stringify(view.toJSON())).toContain('Awaiting worker review');
});

test('worker confirms approval and sees refreshed status', async () => {
  const row = { user_id: 'U1', name: 'Test', category: 'Teenager', approvalStatus: 'pending' };
  API.auth.applications.mockResolvedValueOnce([row]).mockResolvedValueOnce([{ ...row, approvalStatus: 'approved' }]);
  await render(Applications);
  await press('Approve');
  expect(API.auth.approve).not.toHaveBeenCalled();
  await act(async () => { await Alert.alert.mock.calls.at(-1)[2][1].onPress(); });
  expect(API.auth.approve).toHaveBeenCalledWith('U1');
  expect(JSON.stringify(view.toJSON())).toContain('Approved');
});

test('other beneficiary application returns to login pending approval', async () => {
  const navigation = { goBack: jest.fn() };
  API.auth.apply.mockResolvedValue({ message: 'Awaiting approval' });
  await act(async () => { view = create(<Apply navigation={navigation} />); });
  act(() => view.root.findAllByType(TextInput).forEach((input, i) =>
    input.props.onChangeText(['Test','9000000004','test@example.test','C1','example-test','example-test'][i])));
  await press('Elderly person');
  await press('Submit application');
  expect(API.auth.apply).toHaveBeenCalledWith(expect.objectContaining({ centreId: 'C1', category: 'Elderly person' }));
  expect(navigation.goBack).toHaveBeenCalled();
});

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

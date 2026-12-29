import React from 'react';
import { Alert, TextInput, TouchableOpacity } from 'react-native';
import { act, create } from 'react-test-renderer';
import BeneficiaryReview from './BeneficiaryReview';
import { API } from '../services/api';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: callback => require('react').useEffect(callback, [callback]),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: 'worker' } }) }));
jest.mock('../services/api', () => ({
  API: {
    ai: { getRisk: jest.fn() },
    vaccination: { getByBeneficiary: jest.fn() },
    maternal: { getByBeneficiary: jest.fn(), create: jest.fn() },
  },
}));

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

async function renderReview(type) {
  const navigation = { push: jest.fn() };
  const params = { type, beneficiaryId: 'BEN011', name: 'Demo' };
  let view;
  await act(async () => {
    view = create(<BeneficiaryReview navigation={navigation} route={{ params }} />);
  });
  return { view, navigation };
}

test('child review displays scores and doses and keeps the beneficiary ID for all forms', async () => {
  API.ai.getRisk.mockResolvedValue({ growth: { z_scores: { waz: 0, haz: 1, baz: 0 } }, factors: [] });
  API.vaccination.getByBeneficiary.mockResolvedValue([{ _id: '1', date: '2026-01-01', vaccine: 'Demo dose' }]);
  const { view, navigation } = await renderReview('child');
  expect(JSON.stringify(view.toJSON())).toContain('Estimated Z-scores');
  expect(JSON.stringify(view.toJSON())).toContain('Demo dose');
  view.root.findAllByType(TouchableOpacity).forEach(button => button.props.onPress());
  for (const screen of ['Measurements', 'Nutrition', 'Vaccination', 'Attendance']) {
    expect(navigation.push).toHaveBeenCalledWith(screen, { beneficiaryId: 'BEN011' });
  }
});

test('maternal visit saves against the selected record and refreshes history', async () => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  API.ai.getRisk.mockResolvedValue({ factors: [] });
  API.maternal.getByBeneficiary.mockResolvedValueOnce([]).mockResolvedValueOnce([
    { _id: '1', date: '2026-12-01', risk_level: 'moderate' },
  ]);
  const { view } = await renderReview('pregnant_woman');
  act(() => {
    view.root.findAllByType(TextInput).forEach((input, i) => input.props.onChangeText(['60', '11', '120', '80', ''][i]));
  });
  await act(async () => { await view.root.findByType(TouchableOpacity).props.onPress(); });
  expect(API.maternal.create).toHaveBeenCalledWith(expect.objectContaining({ beneficiary_id: 'BEN011', weight: '60' }));
  expect(JSON.stringify(view.toJSON())).toContain('2026-12-01');
  jest.restoreAllMocks();
});

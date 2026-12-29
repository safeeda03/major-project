const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });

function day(value) {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(+date)) return null;
  const canonical = date.toISOString().slice(0, 10);
  return value instanceof Date || (typeof value === 'string' && value.slice(0, 10) === canonical) ? canonical : null;
}

function validateProfile(data) {
  if (typeof data.name !== 'string' || !data.name.trim() || data.name.trim().length > 120)
    return 'Enter a name of up to 120 characters.';
  if (!day(data.dob) || day(data.dob) > today()) return 'Enter a valid birth date through today.';
  if (!['male', 'female'].includes(data.gender)) return 'Select a valid gender.';
  if (!['child', 'pregnant_woman', 'lactating_mother', 'elderly_person'].includes(data.beneficiary_type || 'child'))
    return 'Select a valid beneficiary type.';
  if (['pregnant_woman', 'lactating_mother'].includes(data.beneficiary_type) && data.gender !== 'female')
    return 'Check the gender and maternal category.';
  if (data.contact_phone && !/^\+?\d{10,15}$/.test(String(data.contact_phone).replace(/[ ()-]/g, '')))
    return 'Enter a valid phone number or leave it blank.';
}

function validateDose(data) {
  const date = day(data.date);
  if (!date || date > today() || typeof data.vaccine !== 'string' || !data.vaccine.trim())
    return 'Enter a vaccine and a valid administration date through today.';
  if (data.next_due_date && (!day(data.next_due_date) || day(data.next_due_date) <= date))
    return 'The follow-up date must be later than the vaccination.';
}

function validateVisit(data) {
  const date = day(data.date || new Date());
  if (!date || date > today()) return 'Enter a valid checkup date through today.';
  if (data.lmp_date && (!day(data.lmp_date) || day(data.lmp_date) > date)) return 'Check the last menstrual period date.';
  if (data.next_anc_date && (!day(data.next_anc_date) || day(data.next_anc_date) <= date))
    return 'Next visit must follow the checkup.';
  const sys = Number(data.blood_pressure_systolic);
  const dia = Number(data.blood_pressure_diastolic);
  if ((sys || dia) && !(sys > dia && dia > 0)) return 'Check both blood pressure values.';
  if (!(Number(data.weight) > 0 || Number(data.hemoglobin) > 0 || sys > 0 || String(data.complications || '').trim()))
    return 'Add a measurement or a reported complication.';
}
module.exports = { day, today, validateProfile, validateDose, validateVisit };

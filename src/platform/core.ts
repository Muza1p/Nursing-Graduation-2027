export const highlights = [
  ['ذكريات التخرج', '17901482907410316'],
  ['قادة المرحلة', '17932726620434311'],
  ['أدوية الطوارئ', '18114918106824339'],
  ['أماكن الحقن', '17866187205553489'],
  ['معلومات تمريضية', '18100495970068696'],
] as const;
export function instagramProfile(value: string) {
  const match =
    /^https:\/\/(?:www\.)?instagram\.com\/([a-z0-9._]{1,30})\/?(?:\?.*)?$/i.exec(
      value?.trim(),
    );
  return match && !['.', '..'].includes(match[1]) ? match[1] : 'uofaon.1';
}
export function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[\u064b-\u065fـ]/g, '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}
export function eventTime(date = '', time = '00:00') {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)
  )
    return NaN;
  const stamp = Date.parse(date + 'T' + time + '+03:00');
  return Number.isFinite(stamp) &&
    new Date(stamp + 10800000).toISOString().startsWith(date)
    ? stamp
    : NaN;
}
export function nextEvent(
  c: {
    countdownEnabled?: boolean;
    countdownPublished?: boolean;
    countdownDate?: string;
    countdownTime?: string;
    countdownTitle?: string;
    officialGradCountdownEnabled: boolean;
    officialGradCountdownDate?: string;
    officialGraduationTitle: string;
  },
  now: number,
) {
  const [day, clock] = c.officialGradCountdownDate?.split('T') || [];
  const raw = c.officialGradCountdownDate || '';
  const instant = /(Z|[+-]\d{2}:\d{2})$/.test(raw)
    ? Date.parse(raw)
    : eventTime(day, clock);
  const items = [
    {
      enabled: c.countdownPublished && c.countdownEnabled,
      when: eventTime(c.countdownDate, c.countdownTime),
      title: c.countdownTitle || 'موعد الدفعة',
    },
    {
      enabled: c.officialGradCountdownEnabled,
      when: instant,
      title: c.officialGraduationTitle,
    },
  ];
  return items
    .filter((e) => e.enabled && e.when > now)
    .sort((a, b) => a.when - b.when)[0];
}
export function validAmount(amount: number, remaining: number) {
  return (
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    amount <= 500000 &&
    amount <= remaining
  );
}

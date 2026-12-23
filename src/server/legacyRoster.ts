// Server import source retained unchanged from the original project.
import {OFFICIAL_244_ROSTER} from '../services/officialRosterData';
// Official 46 Unique Scrub Party Old Deposit Records (from 47 raw lines with 1 duplicate "عباس خضير" removed)
export interface InitialScrubStudentSeed {
  studentNumber: number;
  fullName: string;
  preferredTitle: 'nurse_m' | 'nurse_f';
  initialDepositIQD: number;
  totalFeeIQD: number;
}

export const OFFICIAL_46_SCRUB_STUDENTS: InitialScrubStudentSeed[] = [
  { studentNumber: 1, fullName: 'حسين علاء كاظم', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 2, fullName: 'علي محمد', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 3, fullName: 'عباس', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 4, fullName: 'زهراء عبدالله', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 5, fullName: 'محمد باقر', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 6, fullName: 'علي قاسم', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 7, fullName: 'صفا محمد', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 8, fullName: 'شيماء حيدر', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 9, fullName: 'شهد هاشم', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 10, fullName: 'سعاد وليد', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 11, fullName: 'علي أكبر', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 12, fullName: 'غدير مؤيد', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 13, fullName: 'علي جميل', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 14, fullName: 'زهراء حسين محلي', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 15, fullName: 'رقية إسماعيل', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 16, fullName: 'حسين مثنى', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 17, fullName: 'حسين كاظم', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 18, fullName: 'شيماء جابر', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 19, fullName: 'نور مشتاق', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 20, fullName: 'حوراء كاظم ظاهر', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 21, fullName: 'منار ستار', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 22, fullName: 'يوسف أحمد', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 23, fullName: 'مصطفى أحمد موحان', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 24, fullName: 'آيات ثائر', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 25, fullName: 'مريم صباح', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 26, fullName: 'طيبة عقيل', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 27, fullName: 'عباس خضير', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 28, fullName: 'عباس محمد شيال', preferredTitle: 'nurse_m', initialDepositIQD: 1000, totalFeeIQD: 35000 },
  { studentNumber: 29, fullName: 'كرار أحمد', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 30, fullName: 'عبدالله جمال', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 31, fullName: 'زهراء جبار حكيم', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 32, fullName: 'زهراء هادي عبيس', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 33, fullName: 'سكينة قيس', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 34, fullName: 'ضحى رياض', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 35, fullName: 'نرجس مالك', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 36, fullName: 'ملاك فالح', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 37, fullName: 'إسراء رضا علي', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 38, fullName: 'دعاء فوزي', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 39, fullName: 'علي حسين نعيم', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 40, fullName: 'محمد قاسم', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 41, fullName: 'مريم سالم حمزة', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 42, fullName: 'كرار حيدر', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 43, fullName: 'حسين سعد', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 44, fullName: 'آيات حاتم درسون', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 45, fullName: 'سيف مهند', preferredTitle: 'nurse_m', initialDepositIQD: 2000, totalFeeIQD: 35000 },
  { studentNumber: 46, fullName: 'زهراء علي كريم', preferredTitle: 'nurse_f', initialDepositIQD: 2000, totalFeeIQD: 35000 },
];

// 39 Unambiguous 1-to-1 Confirmed Deposit Matches between the 46 old records and the 244 Official Roster
// Total confirmed initial deposits = 38 * 2,000 + 1 * 1,000 = 77,000 IQD
export const CONFIRMED_39_DEPOSIT_MAP = new Map<
  number,
  { seedNumber: number; oldPaymentName: string; depositIQD: number }
>([
  [12, { seedNumber: 37, oldPaymentName: 'إسراء رضا علي', depositIQD: 2000 }],
  [21, { seedNumber: 24, oldPaymentName: 'آيات ثائر', depositIQD: 2000 }],
  [22, { seedNumber: 44, oldPaymentName: 'آيات حاتم درسون', depositIQD: 2000 }],
  [47, { seedNumber: 43, oldPaymentName: 'حسين سعد', depositIQD: 2000 }],
  [52, { seedNumber: 1, oldPaymentName: 'حسين علاء كاظم', depositIQD: 2000 }],
  [55, { seedNumber: 17, oldPaymentName: 'حسين كاظم', depositIQD: 2000 }],
  [57, { seedNumber: 16, oldPaymentName: 'حسين مثنى', depositIQD: 2000 }],
  [61, { seedNumber: 20, oldPaymentName: 'حوراء كاظم ظاهر', depositIQD: 2000 }],
  [70, { seedNumber: 38, oldPaymentName: 'دعاء فوزي', depositIQD: 2000 }],
  [80, { seedNumber: 15, oldPaymentName: 'رقية إسماعيل', depositIQD: 2000 }],
  [95, { seedNumber: 4, oldPaymentName: 'زهراء عبدالله', depositIQD: 2000 }],
  [97, { seedNumber: 46, oldPaymentName: 'زهراء علي كريم', depositIQD: 2000 }],
  [101, { seedNumber: 32, oldPaymentName: 'زهراء هادي عبيس', depositIQD: 2000 }],
  [121, { seedNumber: 33, oldPaymentName: 'سكينة قيس', depositIQD: 2000 }],
  [123, { seedNumber: 45, oldPaymentName: 'سيف مهند', depositIQD: 2000 }],
  [125, { seedNumber: 9, oldPaymentName: 'شهد هاشم', depositIQD: 2000 }],
  [126, { seedNumber: 18, oldPaymentName: 'شيماء جابر', depositIQD: 2000 }],
  [127, { seedNumber: 8, oldPaymentName: 'شيماء حيدر', depositIQD: 2000 }],
  [129, { seedNumber: 7, oldPaymentName: 'صفا محمد', depositIQD: 2000 }],
  [131, { seedNumber: 34, oldPaymentName: 'ضحى رياض', depositIQD: 2000 }],
  [135, { seedNumber: 26, oldPaymentName: 'طيبة عقيل', depositIQD: 2000 }],
  [141, { seedNumber: 27, oldPaymentName: 'عباس خضير', depositIQD: 2000 }],
  [145, { seedNumber: 28, oldPaymentName: 'عباس محمد شيال', depositIQD: 1000 }],
  [147, { seedNumber: 30, oldPaymentName: 'عبدالله جمال', depositIQD: 2000 }],
  [154, { seedNumber: 13, oldPaymentName: 'علي جميل', depositIQD: 2000 }],
  [156, { seedNumber: 39, oldPaymentName: 'علي حسين نعيم', depositIQD: 2000 }],
  [160, { seedNumber: 6, oldPaymentName: 'علي قاسم', depositIQD: 2000 }],
  [166, { seedNumber: 12, oldPaymentName: 'غدير مؤيد', depositIQD: 2000 }],
  [176, { seedNumber: 29, oldPaymentName: 'كرار أحمد', depositIQD: 2000 }],
  [177, { seedNumber: 42, oldPaymentName: 'كرار حيدر', depositIQD: 2000 }],
  [182, { seedNumber: 5, oldPaymentName: 'محمد باقر', depositIQD: 2000 }],
  [204, { seedNumber: 41, oldPaymentName: 'مريم سالم حمزة', depositIQD: 2000 }],
  [205, { seedNumber: 25, oldPaymentName: 'مريم صباح', depositIQD: 2000 }],
  [210, { seedNumber: 23, oldPaymentName: 'مصطفى أحمد موحان', depositIQD: 2000 }],
  [218, { seedNumber: 36, oldPaymentName: 'ملاك فالح', depositIQD: 2000 }],
  [219, { seedNumber: 21, oldPaymentName: 'منار ستار', depositIQD: 2000 }],
  [228, { seedNumber: 35, oldPaymentName: 'نرجس مالك', depositIQD: 2000 }],
  [235, { seedNumber: 19, oldPaymentName: 'نور مشتاق', depositIQD: 2000 }],
  [244, { seedNumber: 22, oldPaymentName: 'يوسف أحمد', depositIQD: 2000 }],
]);

// 7 Old Payment Records that Require Admin Review (linked to 14 candidate students in the 244 official roster):
// - 3 records with slight spelling variation (#14 زهراء حسين محلي -> #92, #31 زهراء جبار حكيم -> #88, #10 سعاد وليد -> #122)
// - 4 records with 1-word or 2-word names shared by multiple official students (#2 علي محمد, #11 علي أكبر, #40 محمد قاسم, #3 عباس)
export const REVIEW_14_CANDIDATES_MAP = new Map<
  number,
  {
    seedNumber: number;
    oldPaymentName: string;
    pendingReviewAmountIQD: number;
    ambiguousGroupKey: string;
    reviewNote: string;
  }
>([
  [
    88,
    {
      seedNumber: 31,
      oldPaymentName: 'زهراء جبار حكيم',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'review-seed-31',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة بمبلغ 2,000 د.ع باسم «زهراء جبار حكيم» تتشابه مع الاسم الرسمي «زهراء جبار حاكم محمد» (اختلاف إملائي: حكيم / حاكم). لم تُحتسب تلقائياً بانتظار تأكيد المشرف.',
    },
  ],
  [
    92,
    {
      seedNumber: 14,
      oldPaymentName: 'زهراء حسين محلي',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'review-seed-14',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة بمبلغ 2,000 د.ع باسم «زهراء حسين محلي» تتشابه مع الاسم الرسمي «زهراء حسين مهلي عجيل» (اختلاف حرف: محلي / مهلي). لم تُحتسب تلقائياً بانتظار تأكيد المشرف.',
    },
  ],
  [
    122,
    {
      seedNumber: 10,
      oldPaymentName: 'سعاد وليد',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'review-seed-10',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة بمبلغ 2,000 د.ع باسم «سعاد وليد» تتشابه في اسم الأب مع الاسم الرسمي «سؤدد وليد عبيد فرحان» (اختلاف إملائي: سعاد / سؤدد). لم تُحتسب تلقائياً بانتظار تأكيد المشرف.',
    },
  ],
  [
    152,
    {
      seedNumber: 11,
      oldPaymentName: 'علي أكبر',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-11-ali-akbar',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المركب «علي أكبر» فقط بدون اسم الأب، ويشترك فيها طالبان في شعبة 3: (ت 152: علي اكبر حسين عبيد عطيوي) و(ت 153: علي أكبر ساجد شنباره كيطان).',
    },
  ],
  [
    153,
    {
      seedNumber: 11,
      oldPaymentName: 'علي أكبر',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-11-ali-akbar',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المركب «علي أكبر» فقط بدون اسم الأب، ويشترك فيها طالبان في شعبة 3: (ت 152: علي اكبر حسين عبيد عطيوي) و(ت 153: علي أكبر ساجد شنباره كيطان).',
    },
  ],
  [
    161,
    {
      seedNumber: 2,
      oldPaymentName: 'علي محمد',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-2-ali-mohammed',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم الثنائي «علي محمد» فقط، ويشترك فيها طالبان في شعبة 3: (ت 161: علي محمد كواد حسين) و(ت 162: علي محمد لفته كطش).',
    },
  ],
  [
    162,
    {
      seedNumber: 2,
      oldPaymentName: 'علي محمد',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-2-ali-mohammed',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم الثنائي «علي محمد» فقط، ويشترك فيها طالبان في شعبة 3: (ت 161: علي محمد كواد حسين) و(ت 162: علي محمد لفته كطش).',
    },
  ],
  [
    190,
    {
      seedNumber: 40,
      oldPaymentName: 'محمد قاسم',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-40-mohammed-qasim',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم الثنائي «محمد قاسم» فقط، ويشترك فيها طالبان في شعبة 4: (ت 190: محمد قاسم ابوالسود عطيه) و(ت 191: محمد قاسم زغير عكاب).',
    },
  ],
  [
    191,
    {
      seedNumber: 40,
      oldPaymentName: 'محمد قاسم',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-40-mohammed-qasim',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم الثنائي «محمد قاسم» فقط، ويشترك فيها طالبان في شعبة 4: (ت 190: محمد قاسم ابوالسود عطيه) و(ت 191: محمد قاسم زغير عكاب).',
    },
  ],
  [
    139,
    {
      seedNumber: 3,
      oldPaymentName: 'عباس',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-3-abbas',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المفرد «عباس» فقط بدون اسم الأب، ويوجد 5 طلاب باسم «عباس» في شعبة 3 غير مسجل لهم عربون مؤكد (ت: 139، 140، 142، 143، 144).',
    },
  ],
  [
    140,
    {
      seedNumber: 3,
      oldPaymentName: 'عباس',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-3-abbas',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المفرد «عباس» فقط بدون اسم الأب، ويوجد 5 طلاب باسم «عباس» في شعبة 3 غير مسجل لهم عربون مؤكد (ت: 139، 140، 142، 143، 144).',
    },
  ],
  [
    142,
    {
      seedNumber: 3,
      oldPaymentName: 'عباس',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-3-abbas',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المفرد «عباس» فقط بدون اسم الأب، ويوجد 5 طلاب باسم «عباس» في شعبة 3 غير مسجل لهم عربون مؤكد (ت: 139، 140، 142، 143، 144).',
    },
  ],
  [
    143,
    {
      seedNumber: 3,
      oldPaymentName: 'عباس',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-3-abbas',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المفرد «عباس» فقط بدون اسم الأب، ويوجد 5 طلاب باسم «عباس» في شعبة 3 غير مسجل لهم عربون مؤكد (ت: 139، 140، 142، 143، 144).',
    },
  ],
  [
    144,
    {
      seedNumber: 3,
      oldPaymentName: 'عباس',
      pendingReviewAmountIQD: 2000,
      ambiguousGroupKey: 'ambig-seed-3-abbas',
      reviewNote:
        'تحتاج إلى مراجعة: توجد دفعة قديمة واحدة بمبلغ 2,000 د.ع وردت بالاسم المفرد «عباس» فقط بدون اسم الأب، ويوجد 5 طلاب باسم «عباس» في شعبة 3 غير مسجل لهم عربون مؤكد (ت: 139، 140، 142، 143، 144).',
    },
  ],
]);

export const SUBMITTED_46_RAW_NAMES_WITH_DUPLICATE_NOTE: string[] = [
  'حسين علاء كاظم',
  'علي محمد',
  'عباس حمزة عودة',
  'زهراء عبدالله',
  'محمد باقر',
  'علي قاسم',
  'صفا محمد',
  'شيماء حيدر',
  'شهد هاشم',
  'سؤددوليد',
  'علي اكبر',
  'غدير مؤيد',
  'علي جميل',
  'زهراء حسين مهلي',
  'رقية اسماعيل',
  'حسين مثنى',
  'حسين كاظم',
  'شيماء جابر',
  'نور مشتاق',
  'حوراء كاظم ظاهر',
  'منار ستار',
  'يوسف احمد',
  'مصطفى احمد موحان',
  'ايات ثائر',
  'مريم صباح',
  'طيبة عقيل',
  'عباس خضير',
  'عباس خضير', // Duplicate noted in source ("عباس خضير مكرر مرتين") — handled as 1 single record
  'عباس محمد شيال ١',
  'كرار احمد',
  'عبدالله جمال',
  'زهراء جبار حاكم',
  'زهراء هادي عبيس',
  'سكينة قيس',
  'ضحى رياض',
  'نرجس مالك',
  'ملاك فالح',
  'اسراء رضا علي',
  'دعاء فوزي',
  'علي حسين نعيم',
  'محمد قاسم',
  'مريم سالم حمزة',
  'كرار حيدر',
  'حسين سعد',
  'ايات حاتم درسون',
  'سيف مهند',
  'زهراء علي كريم',
];

export const INITIAL_6_BULK_IMPORT_TEXT = [
  'محمد باقر حسن - 35000',
  'علي أكبر حسين عبيد - 35000',
  'مريم صباح - 35000',
  'علي قاسم عادل عبود - 35000',
  'حسن سلام زيدان - 30000 - بدون كروة',
  'يارا محمد علاوي - 35000',
].join('\n');


export function historicalImport(){
 return {roster:OFFICIAL_244_ROSTER,original:OFFICIAL_46_SCRUB_STUDENTS,confirmed:[...CONFIRMED_39_DEPOSIT_MAP],manual:[...REVIEW_14_CANDIDATES_MAP],raw:SUBMITTED_46_RAW_NAMES_WITH_DUPLICATE_NOTE,initial:INITIAL_6_BULK_IMPORT_TEXT};
}

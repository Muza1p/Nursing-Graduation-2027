import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI, Type } from '@google/genai';
import {
  getAICenterHealthAndStatus,
  normalizeBackendRole,
  executeFreeAIRequest,
  deterministicParseStudentListForPreview,
  generateAnnouncementDraft,
  verifyAssistantPermission,
  AIAssistantId,
  AIProviderId,
} from './src/server/aiCenterEngine';

const PORT = 3000;

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  // =========================================================================
  // API 1: Server-Side AI Receipt Analysis via @google/genai (Requirement 6)
  // =========================================================================
  app.post('/api/receipts/analyze', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        expectedAmountIQD,
        studentName,
        submittedReference = '',
        submittedDate = '',
        expectedRecipientCard = '6132013829',
        existingReferences = [],
        isDuplicateImageHash = false,
      } = req.body || {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({
          error: 'بيانات صورة الوصل غير متوفرة للتحليل.',
        });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      const ai = createGeminiClient();

      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY_NOT_CONFIGURED',
          message:
            'مفتاح خدمة Gemini API غير مهيأ على الخادم حالياً؛ تم تحويل الوصل إلى المراجعة البشرية المباشرة للمشرف.',
        });
        return;
      }

      const promptText = `أنت مدقق مالي ذكي مختص بفحص وصولات الدفع والتحويل المالي العراقية (وبالأخص تطبيق SuperQi وبطاقات Qi / Mastercard).
قم بتحليل صورة وصل التحويل المرفقة واستخراج البيانات الظاهرة فيها بدقة تامة دون تخمين أي معلومة غير ظاهرة:
1. المبلغ المحوّل بالدينار العراقي (extractedAmountIQD) كرقم صحيح إن ظهر (مثلاً 35000 أو 15000 أو 2000).
2. تاريخ العملية ووقتها الظاهر في الوصل (extractedDateTime).
3. رقم العملية أو الرقم المرجعي (extractedReferenceNumber).
4. اسم المرسل إذا ظهر في الوصل (extractedSenderName).
5. بيانات المستلم أو رقم بطاقة المستلم الظاهر في الوصل (extractedRecipientInfo).
6. هل يظهر رقم بطاقة الاستلام المستهدف (${expectedRecipientCard}) أو جزء متطابق منه أو اسم المستلم بوضوح؟ (recipientCardMatched).
7. حالة العملية الظاهرة في الوصل مثل ناجحة / مكتملة / قيد المعالجة (extractedStatus).
8. هل الصورة واضحة ومقروءة وتمثل وصل تحويل مالي فعلي؟ (isImageClear و isReceiptDocument).

قارن ما يظهر في الصورة مع البيانات التي أدخلها الطالب:
- اسم الطالب المدخل: "${studentName || ''}"
- المبلغ المدخل من الطالب: ${Number(expectedAmountIQD) || 0} دينار عراقي
- رقم العملية المدخل من الطالب: "${submittedReference || 'غير مدخل'}"
- تاريخ العملية المدخل من الطالب: "${submittedDate || 'غير مدخل'}"
- رقم بطاقة الاستلام الرسمي المطلوب: "${expectedRecipientCard}"

أعد النتيجة بصيغة JSON حصراً وفق المخطط المحدد.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanBase64,
              },
            },
            {
              text: promptText,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedAmountIQD: {
                type: Type.NUMBER,
                description:
                  'المبلغ المحول المستخرج من صورة الوصل بالدينار العراقي كرقم، أو 0 إذا لم يظهر.',
              },
              amountFoundInImage: {
                type: Type.BOOLEAN,
                description: 'هل ظهر مبلغ مالي واضح في الصورة؟',
              },
              extractedDateTime: {
                type: Type.STRING,
                description: 'تاريخ ووقت العملية الظاهر في الوصل أو سلسلة نصية فارغة.',
              },
              extractedReferenceNumber: {
                type: Type.STRING,
                description: 'رقم العملية أو المرجع الظاهر في الوصل أو سلسلة نصية فارغة.',
              },
              extractedSenderName: {
                type: Type.STRING,
                description: 'اسم المرسل الظاهر في الوصل أو سلسلة نصية فارغة.',
              },
              extractedRecipientInfo: {
                type: Type.STRING,
                description: 'بيانات المستلم أو رقم البطاقة الظاهر في الوصل.',
              },
              recipientCardMatched: {
                type: Type.BOOLEAN,
                description:
                  'هل بيانات المستلم أو رقم البطاقة (6132013829) واضح ومتطابق في الوصل؟',
              },
              extractedStatus: {
                type: Type.STRING,
                description: 'حالة العملية الظاهرة في الوصل (مثال: ناجحة / مكتملة).',
              },
              isImageClear: {
                type: Type.BOOLEAN,
                description: 'هل الصورة واضحة ونصوصها مقروءة؟',
              },
              isReceiptDocument: {
                type: Type.BOOLEAN,
                description: 'هل الصورة تمثل إشعار أو وصل تحويل مالي؟',
              },
              discrepancies: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                },
                description: 'قائمة بأي تناقضات أو ملاحظات بين بيانات الوصل وما أدخله الطالب.',
              },
              summaryArabic: {
                type: Type.STRING,
                description: 'ملخص عربي دقيق للمشرف المالي حول نتيجة فحص الوصل.',
              },
            },
            required: [
              'extractedAmountIQD',
              'amountFoundInImage',
              'extractedDateTime',
              'extractedReferenceNumber',
              'extractedSenderName',
              'extractedRecipientInfo',
              'recipientCardMatched',
              'extractedStatus',
              'isImageClear',
              'isReceiptDocument',
              'discrepancies',
              'summaryArabic',
            ],
          },
        },
      });

      const rawText = (response.text || '{}').trim();
      const parsed = JSON.parse(rawText);

      const extractedRef = String(parsed.extractedReferenceNumber || '').trim();
      const cleanSubmittedRef = String(submittedReference || '').trim();
      const normalizedExistingRefs = new Set(
        (Array.isArray(existingReferences) ? existingReferences : [])
          .map((r: string) => String(r || '').trim().toLowerCase())
          .filter(Boolean)
      );

      const isDuplicateRef =
        (extractedRef.length >= 4 &&
          normalizedExistingRefs.has(extractedRef.toLowerCase())) ||
        (cleanSubmittedRef.length >= 4 &&
          normalizedExistingRefs.has(cleanSubmittedRef.toLowerCase()));

      const extractedAmt =
        parsed.amountFoundInImage && Number(parsed.extractedAmountIQD) > 0
          ? Number(parsed.extractedAmountIQD)
          : null;

      const expectedAmt = Number(expectedAmountIQD) || 0;
      const amountMatches =
        extractedAmt !== null &&
        expectedAmt > 0 &&
        Math.abs(extractedAmt - expectedAmt) === 0;

      // Determine exact classification per Requirement 6:
      // - البيانات متطابقة مبدئياً
      // - المبلغ غير متطابق
      // - رقم العملية مكرر
      // - بيانات المستلم غير واضحة
      // - الصورة غير واضحة
      // - يحتاج إلى مراجعة المشرف
      let classification = 'يحتاج إلى مراجعة المشرف';
      const discrepancies: string[] = Array.isArray(parsed.discrepancies)
        ? [...parsed.discrepancies]
        : [];

      if (isDuplicateRef || isDuplicateImageHash) {
        classification = 'رقم العملية مكرر';
        if (isDuplicateRef) {
          discrepancies.unshift(
            'تحذير أمني: رقم العملية أو المرجع مسجل مسبقاً في عملية أخرى داخل قاعدة البيانات.'
          );
        }
        if (isDuplicateImageHash) {
          discrepancies.unshift(
            'تحذير أمني: صورة الوصل المرفوعة مطابقة بصمياً (SHA-256) لوصل مرفوع سابقاً.'
          );
        }
      } else if (!parsed.isImageClear || !parsed.isReceiptDocument) {
        classification = 'الصورة غير واضحة';
      } else if (extractedAmt !== null && !amountMatches) {
        classification = 'المبلغ غير متطابق';
        discrepancies.unshift(
          `المبلغ الظاهر في الوصل (${extractedAmt.toLocaleString('en-US')} د.ع) يختلف عن المبلغ الذي أدخله الطالب (${expectedAmt.toLocaleString('en-US')} د.ع).`
        );
      } else if (!parsed.recipientCardMatched || !parsed.extractedRecipientInfo) {
        classification = 'بيانات المستلم غير واضحة';
      } else if (
        parsed.isImageClear &&
        parsed.isReceiptDocument &&
        amountMatches &&
        parsed.recipientCardMatched &&
        !isDuplicateRef
      ) {
        classification = 'البيانات متطابقة مبدئياً';
      } else {
        classification = 'يحتاج إلى مراجعة المشرف';
      }

      res.json({
        analyzedAt: new Date().toISOString(),
        analyzedByEngine: 'gemini_ai',
        classification,
        extractedAmountIQD: extractedAmt,
        extractedDateTime: parsed.extractedDateTime || null,
        extractedReferenceNumber: extractedRef || null,
        extractedSenderName: parsed.extractedSenderName || null,
        extractedRecipientInfo: parsed.extractedRecipientInfo || null,
        recipientCardMatched: Boolean(parsed.recipientCardMatched),
        extractedStatus: parsed.extractedStatus || null,
        isImageClear: Boolean(parsed.isImageClear),
        amountMatchesSubmitted: amountMatches,
        isDuplicateReference: isDuplicateRef,
        isDuplicateImageHash: Boolean(isDuplicateImageHash),
        discrepancies,
        summaryArabic:
          parsed.summaryArabic ||
          'تم تحليل صورة الوصل بواسطة الذكاء الاصطناعي. يرجى مراجعة المشرف المخوّل للتأكد الفعلي من وصول المبلغ قبل الاعتماد.',
        requiresHumanSupervisorReview: true,
      });
    } catch (error: any) {
      console.error('[Server /api/receipts/analyze Error]:', error?.message || error);
      res.status(500).json({
        error: 'RECEIPT_AI_ANALYSIS_FAILED',
        message:
          error?.message ||
          'تعذر إكمال التحليل الآلي للصورة؛ تم حفظ الوصل للمراجعة اليدوية المباشرة من قِبل المشرف المخوّل.',
      });
    }
  });

  // =========================================================================
  // API 2: AI Graduation Trends Studio — Service Status & Capabilities
  // =========================================================================
  const recentGenerationTimestamps = new Map<string, number>();

  app.get('/api/ai-studio/status', async (_req, res) => {
    const ai = createGeminiClient();
    const hasApiKey = Boolean(ai);
    res.json({
      configured: hasApiKey,
      hasKey: hasApiKey,
      textModelAvailable: hasApiKey,
      visionAnalysisAvailable: hasApiKey,
      promptSuggestionAvailable: hasApiKey,
      directFreeImageToImageAvailable: false,
      noteArabic:
        'يعمل استوديو ترندات التخرج AI بنظام مكتبة الأوصاف الذكية الجاهزة والربط مع أدوات التوليد الخارجية المجانية بدون الحاجة لأي اشتراك مدفوع.',
    });
  });

  // =========================================================================
  // API 3: Smart Photo Visual Analysis & Trend Recommendation (gemini-3.8-flash)
  // =========================================================================
  app.post('/api/ai-studio/analyze-photo', async (req, res) => {
    try {
      const { imageBase64, mimeType = 'image/jpeg', selectedCategoryId = '' } = req.body || {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({
          error: 'MISSING_IMAGE',
          message: 'يرجى رفع صورة واضحة أولاً لإجراء التحليل الذكي.',
        });
        return;
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY_NOT_CONFIGURED',
          message:
            'خدمة التحليل الذكي عبر الخادم تحتاج إلى تهيئة مفتاح GEMINI_API_KEY في إعدادات الخادم (Settings > Secrets).',
        });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
      const analysisPrompt = `أنت مخرج فني وخبير تصوير في «استوديو ترندات التخرج AI» لطلاب قسم التمريض دفعة 2027.
حلّل الخصائص البصرية العامة للصورة المرفوعة فقط (زاوية الالتقاط، الإضاءة، الألوان السائدة، نوع اللقطة بورتريه أو كاملة، وضوح الملامح العامة لتركيب المشهد) دون استنتاج أي معلومات شخصية أو حساسة أو ادعاء التعرّف على الهوية الحقيقية للشخص.
الفئة المختارة حالياً من الطالب: "${selectedCategoryId || 'عام'}".
اقترح:
1. ملخصاً بصرياً لطيفاً واحترافياً للصورة باللغة العربية (lightingAndAngleSummary).
2. أفضل 3 أساليب فنية تناسب إضاءة وزاوية هذه الصورة (recommendedStyles).
3. أفضل 3 خلفيات تخرج أو تمريض تناسب الصورة (recommendedBackgrounds).
4. أفضل 3 أفكار ترند من فئات (الطفل الخريج، الطفل الممرض، من حلم الطفولة إلى التخرج، ترندات تخرج التمريض، مختبر الأفكار المجنونة) تناسب هذه اللقطة (recommendedTrendTitles).
5. وصفاً احترافياً مخصصاً لتوليد أو تحويل الصورة مع الحفاظ على الملامح المميزة للوجه قدر الإمكان باللغة العربية (suggestedArabicPrompt) وباللغة الإنجليزية الدقيقة لنماذج توليد الصور (suggestedEnglishPrompt).`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanBase64,
              },
            },
            {
              text: analysisPrompt,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lightingAndAngleSummary: {
                type: Type.STRING,
                description: 'تحليل عام ولطيف للإضاءة والزاوية وجودة اللقطة باللغة العربية.',
              },
              framingQuality: {
                type: Type.STRING,
                description: 'تقييم وضوح الزاوية للتحويل الفني (ممتازة / جيدة / تحتاج تقريب).',
              },
              recommendedStyles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 أساليب فنية مقترحة تناسب الصورة.',
              },
              recommendedBackgrounds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 خلفيات مقترحة تناسب الصورة.',
              },
              recommendedTrendTitles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 أفكار ترند مقترحة للطالب.',
              },
              suggestedArabicPrompt: {
                type: Type.STRING,
                description: 'وصف عربي متكامل لتوليد التصميم مع الحفاظ على الملامح.',
              },
              suggestedEnglishPrompt: {
                type: Type.STRING,
                description: 'Detailed English image generation/editing prompt preserving facial features.',
              },
            },
            required: [
              'lightingAndAngleSummary',
              'framingQuality',
              'recommendedStyles',
              'recommendedBackgrounds',
              'recommendedTrendTitles',
              'suggestedArabicPrompt',
              'suggestedEnglishPrompt',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({
        success: true,
        analyzedAt: new Date().toISOString(),
        modelUsed: 'gemini-3.8-flash',
        analysis: parsed,
      });
    } catch (error: any) {
      console.error('[Server /api/ai-studio/analyze-photo Error]:', error?.message || error);
      res.status(500).json({
        error: 'PHOTO_ANALYSIS_FAILED',
        message:
          error?.message ||
          'تعذر إكمال التحليل الذكي للصورة في الوقت الحالي؛ يمكنك اختيار الفكرة وتخصيص الوصف مباشرة.',
      });
    }
  });

  // =========================================================================
  // API 4: Non-Repetitive Creative Trend Idea & Prompt Generator (gemini-3.8-flash)
  // =========================================================================
  app.post('/api/ai-studio/suggest-idea', async (req, res) => {
    try {
      const {
        categoryId = 'crazy_ideas_lab',
        categoryLabel = 'مختبر الأفكار المجنونة',
        currentStyle = 'واقعي سينمائي',
        studentName = '',
        previousSuggestions = [],
      } = req.body || {};

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'GEMINI_API_KEY_NOT_CONFIGURED',
          message: 'مفتاح GEMINI_API_KEY غير متوفر على الخادم لتوليد اقتراحات فورية.',
        });
        return;
      }

      const avoidList = Array.isArray(previousSuggestions)
        ? previousSuggestions.slice(-8).join(' | ')
        : '';

      const prompt = `أنت مبتكر ترندات تخرج إبداعية لطلاب قسم التمريض دفعة 2027 على Instagram وTikTok.
ابتكر فكرة ترند جديدة كلياً ومبهرة ضمن فئة: "${categoryLabel}" (${categoryId}) وبالأسلوب الفني: "${currentStyle}".
${studentName ? `اسم الطالب الاختياري للدمج: "${studentName}".` : ''}
${avoidList ? `تجنّب كلياً تكرار أي من هذه الأفكار السابقة: [${avoidList}].` : ''}
اجعل الفكرة تجمع بين هوية التمريض وفرحة التخرج أو التحويل الفني (مثل الطفل الخريج، الطفل الممرض، حلم الطفولة، البوستر السينمائي، المجسمات ثلاثية الأبعاد، أو التراث العراقي العصري) مع التأكيد على الحفاظ على ملامح الوجه المميزة قدر الإمكان.`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ideaTitle: {
                type: Type.STRING,
                description: 'عنوان جذاب ومبتكر للفكرة باللغة العربية.',
              },
              sceneDescriptionArabic: {
                type: Type.STRING,
                description: 'وصف تفصيلي للمشهد باللغة العربية جاهز لوضعه في مربع الوصف.',
              },
              englishGenerationPrompt: {
                type: Type.STRING,
                description: 'Detailed English prompt for image generation/editing preserving facial identity.',
              },
              suggestedCaptionArabic: {
                type: Type.STRING,
                description: 'عبارة قصيرة ملهمة مناسبة للنشر على Instagram أو TikTok.',
              },
              recommendedAspectRatio: {
                type: Type.STRING,
                description: 'المقاس الأنسب: 9:16 أو 4:5 أو 1:1',
              },
            },
            required: [
              'ideaTitle',
              'sceneDescriptionArabic',
              'englishGenerationPrompt',
              'suggestedCaptionArabic',
              'recommendedAspectRatio',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      res.json({
        success: true,
        modelUsed: 'gemini-3.8-flash',
        suggestion: parsed,
      });
    } catch (error: any) {
      console.error('[Server /api/ai-studio/suggest-idea Error]:', error?.message || error);
      res.status(500).json({
        error: 'IDEA_SUGGESTION_FAILED',
        message: error?.message || 'تعذر توليد فكرة جديدة حالياً.',
      });
    }
  });

  // =========================================================================
  // API 5: Real AI Image Generation & Face-Preserving Image Editing
  // Uses @google/genai ('gemini-3.1-flash-lite-image') on the server
  // =========================================================================
  app.post('/api/ai-studio/generate-image', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        promptArabic = '',
        promptEnglish = '',
        transformationType = 'nursing_cinema',
        artStyle = 'cinematic_realistic',
        backgroundSetting = 'luxury_studio',
        aspectRatio = '4:5',
        studentName = '',
        shortCaption = '',
        clientSessionKey = 'anonymous',
      } = req.body || {};

      // Prevent accidental rapid duplicate costly requests (cooldown 4 seconds per session)
      const now = Date.now();
      const lastReq = recentGenerationTimestamps.get(String(clientSessionKey)) || 0;
      if (now - lastReq < 4000) {
        res.status(429).json({
          error: 'RATE_LIMITED_COOLDOWN',
          message: 'يرجى الانتظار بضع ثوانٍ قبل إرسال طلب توليد جديد لمنع الطلبات المكررة.',
        });
        return;
      }
      recentGenerationTimestamps.set(String(clientSessionKey), now);

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'FREE_DIRECT_API_UNAVAILABLE',
          message:
            'خدمة التوليد المباشر للصور الشخصية داخل الموقع غير متاحة مجاناً بدون واجهة خارجية. يمكنك نسخ الوصف الجاهز المُعدّ لك وتجربته مباشرة في الأدوات الخارجية المجانية بنقرة واحدة.',
        });
        return;
      }

      // Map 4:5 (Instagram vertical) to 3:4 for imageConfig compatibility
      const mappedAspectRatio =
        aspectRatio === '9:16'
          ? '9:16'
          : aspectRatio === '1:1'
          ? '1:1'
          : aspectRatio === '16:9'
          ? '16:9'
          : aspectRatio === '4:3'
          ? '4:3'
          : '3:4';

      const fullInstruction = `Create a high-end, luxury graduation trend portrait for a 2027 Nursing cohort student.
Transformation Concept: ${transformationType}.
Artistic Style: ${artStyle}.
Background / Environment: ${backgroundSetting}.
Detailed Creative Direction: ${promptEnglish || promptArabic}.
User Custom Description (Arabic): ${promptArabic}.
${studentName ? `Include subtle, tasteful visual space for student name "${studentName}".` : ''}
${shortCaption ? `Mood / Theme Quote: "${shortCaption}".` : ''}
CRITICAL IDENTITY & QUALITY RULES:
- Preserve the subject's distinctive facial features, eye shape, smile, head structure, and visual identity from the reference photo as closely as possible.
- Color palette: refined deep navy blue, clinical turquoise/teal, crisp white, and warm cinematic studio lighting.
- Do not add any watermarks or fake official seals.`;

      const parts: any[] = [];
      if (imageBase64 && typeof imageBase64 === 'string') {
        const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        });
      }
      parts.push({ text: fullInstruction });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite-image',
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio: mappedAspectRatio,
          },
        },
      });

      let generatedImageDataUrl: string | null = null;
      let modelNotes = '';

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.inlineData?.data) {
          const outMime = part.inlineData.mimeType || 'image/png';
          generatedImageDataUrl = `data:${outMime};base64,${part.inlineData.data}`;
        } else if (part.text) {
          modelNotes += part.text + ' ';
        }
      }

      if (!generatedImageDataUrl) {
        res.status(422).json({
          error: 'NO_IMAGE_RETURNED_FROM_MODEL',
          message:
            'التوليد المباشر داخل الخادم غير متاح مجاناً في هذه اللحظة. تم تجهيز الوصف المخصص لك بالكامل لنسخه واستخدامه في الأدوات الخارجية المجانية.',
          modelNotes: modelNotes.trim(),
        });
        return;
      }

      res.json({
        success: true,
        engine: 'gemini_ai_image',
        modelUsed: 'gemini-3.1-flash-lite-image',
        imageDataUrl: generatedImageDataUrl,
        modelNotes: modelNotes.trim(),
        generatedAt: new Date().toISOString(),
      });
    } catch (error: any) {
      const rawMsg = String(error?.message || error || '');
      console.error('[Server /api/ai-studio/generate-image Error]:', rawMsg);

      res.status(503).json({
        error: 'FREE_DIRECT_GENERATION_UNAVAILABLE',
        technicalReason: rawMsg.slice(0, 200),
        message:
          'التوليد المباشر للصور داخل الموقع غير متاح مجاناً حالياً (لا توجد واجهة API مجانية مفتوحة لتعديل الوجوه مباشرة دون اشتراك). يمكنك نسخ الوصف الجاهز بنقرة واحدة واستخدامه مباشرة في الأدوات الخارجية المجانية المتاحة أدناه.',
      });
    }
  });

  // =========================================================================
  // API 6: MODULE 3 — TELEGRAM BOT INTEGRATION (Server-Only Token Security)
  // Automatic /start & /stop Registration + Role-Verified 3-Tier Dispatch + Batching
  // =========================================================================
  const TELEGRAM_SUBS_FILE = path.join(process.cwd(), '.telegram-subscribers.json');
  interface ServerTelegramSubscriber {
    id: string;
    chatId: string;
    telegramUsername?: string;
    telegramFirstName?: string;
    userId: string;
    studentId?: string;
    studentNumber?: number;
    fullName: string;
    role: 'student' | 'supervisor' | 'admin';
    roleVerifiedByAdmin: boolean;
    autoSubscribedViaStart: boolean;
    status: 'active' | 'unsubscribed' | 'blocked_by_user';
    notificationsEnabled: boolean;
    linkedAt: string;
    updatedAt: string;
  }

  let lastProcessedTelegramUpdateId = 0;

  function loadServerTelegramSubscribers(): Map<string, ServerTelegramSubscriber> {
    const map = new Map<string, ServerTelegramSubscriber>();
    try {
      if (fs.existsSync(TELEGRAM_SUBS_FILE)) {
        const raw = fs.readFileSync(TELEGRAM_SUBS_FILE, 'utf-8');
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && item.chatId) {
              map.set(String(item.chatId), item);
            }
          }
        }
      }
    } catch {
      // ignore read errors
    }
    return map;
  }

  function saveServerTelegramSubscribers(map: Map<string, ServerTelegramSubscriber>) {
    try {
      const list = Array.from(map.values());
      fs.writeFileSync(TELEGRAM_SUBS_FILE, JSON.stringify(list, null, 2), 'utf-8');
    } catch {
      // ignore write errors
    }
  }

  const serverTelegramSubs = loadServerTelegramSubscribers();

  function upsertAutoTelegramSubscriber(params: {
    chatId: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    status: 'active' | 'unsubscribed' | 'blocked_by_user';
    startPayload?: string;
  }): ServerTelegramSubscriber {
    const cleanChatId = String(params.chatId).trim();
    const existing = serverTelegramSubs.get(cleanChatId);
    const nowIso = new Date().toISOString();
    const displayFullName =
      [params.firstName, params.lastName].filter(Boolean).join(' ').trim() ||
      existing?.fullName ||
      (params.username ? `@${params.username.replace(/^@/, '')}` : `مشترك تيليجرام #${cleanChatId.slice(-4)}`);

    // Preserve verified role if already verified by Admin; never allow self-escalation to supervisor
    const record: ServerTelegramSubscriber = {
      id: existing?.id || `tg-sub-${cleanChatId}`,
      chatId: cleanChatId,
      telegramUsername: params.username?.replace(/^@/, '') || existing?.telegramUsername,
      telegramFirstName: params.firstName || existing?.telegramFirstName || 'مشترك الدفعة',
      userId: existing?.userId || `tg-auto-${cleanChatId}`,
      studentId: existing?.studentId,
      studentNumber: existing?.studentNumber,
      fullName: existing?.roleVerifiedByAdmin ? existing.fullName : displayFullName,
      role: existing?.roleVerifiedByAdmin ? existing.role : 'student',
      roleVerifiedByAdmin: Boolean(existing?.roleVerifiedByAdmin),
      autoSubscribedViaStart: existing ? existing.autoSubscribedViaStart : true,
      status: params.status,
      notificationsEnabled: params.status === 'active',
      linkedAt: existing?.linkedAt || nowIso,
      updatedAt: nowIso,
    };

    serverTelegramSubs.set(cleanChatId, record);
    saveServerTelegramSubscribers(serverTelegramSubs);
    return record;
  }

  const dispatchedIdempotencyKeys = new Map<
    string,
    {
      sentCount: number;
      failedCount: number;
      successfulChatIds: string[];
      failedChatIds: string[];
      blockedChatIds: string[];
      timestamp: number;
    }
  >();

  async function sendSingleTelegramMessageWithRetry(
    botToken: string,
    chatId: string,
    text: string,
    parseMode = 'HTML',
    maxRetries = 1,
    options?: { imageUrl?: string; linkUrl?: string }
  ): Promise<{ ok: boolean; isBlockedByUser: boolean; errorDescription?: string }> {
    const cleanImageUrl = String(options?.imageUrl || '').trim();
    const cleanLinkUrl = String(options?.linkUrl || '').trim();

    const replyMarkup =
      cleanLinkUrl && cleanLinkUrl.startsWith('http')
        ? {
            inline_keyboard: [
              [
                {
                  text: '🔗 فتح الرابط المرفق في المنصة',
                  url: cleanLinkUrl,
                },
              ],
            ],
          }
        : undefined;

    // If a valid https image URL is attached and caption fits within Telegram limits, try sendPhoto first
    if (cleanImageUrl.startsWith('https://') && text.length <= 1000) {
      try {
        const photoUrl = `https://api.telegram.org/bot${botToken}/sendPhoto`;
        const photoPayload: Record<string, any> = {
          chat_id: chatId,
          photo: cleanImageUrl,
          caption: text,
          parse_mode: parseMode,
        };
        if (replyMarkup) {
          photoPayload.reply_markup = replyMarkup;
        }
        const photoRes = await fetch(photoUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(photoPayload),
        });
        const photoData: any = await photoRes.json();
        if (photoRes.ok && photoData?.ok) {
          return { ok: true, isBlockedByUser: false };
        }
      } catch {
        // Fallback to sendMessage below if sendPhoto fails
      }
    }

    const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const msgPayload: Record<string, any> = {
          chat_id: chatId,
          text,
          parse_mode: parseMode,
          disable_web_page_preview: !cleanLinkUrl,
        };
        if (replyMarkup) {
          msgPayload.reply_markup = replyMarkup;
        }

        const tgRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msgPayload),
        });
        const data: any = await tgRes.json();
        if (tgRes.ok && data?.ok) {
          return { ok: true, isBlockedByUser: false };
        }
        const errCode = Number(data?.error_code) || tgRes.status;
        const desc = String(data?.description || '');
        if (
          errCode === 403 ||
          desc.toLowerCase().includes('blocked by the user') ||
          desc.toLowerCase().includes('user is deactivated')
        ) {
          return { ok: false, isBlockedByUser: true, errorDescription: desc };
        }
        if (errCode === 429) {
          const retryAfterSec = Math.min(Number(data?.parameters?.retry_after) || 1, 5);
          await new Promise((r) => setTimeout(r, retryAfterSec * 1000));
          continue;
        }
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        return { ok: false, isBlockedByUser: false, errorDescription: desc || `HTTP ${errCode}` };
      } catch (e: any) {
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 400));
          continue;
        }
        return { ok: false, isBlockedByUser: false, errorDescription: e?.message || 'Network error' };
      }
    }
    return { ok: false, isBlockedByUser: false, errorDescription: 'Unknown error' };
  }

  async function processIncomingTelegramUpdate(update: any, botToken: string) {
    const message = update?.message || update?.edited_message;
    if (!message || !message.chat?.id) return null;

    const chatId = String(message.chat.id);
    const username = message.from?.username ? `@${message.from.username}` : '';
    const firstName = message.from?.first_name || 'زميلنا العزيز';
    const lastName = message.from?.last_name || '';
    const rawText = String(message.text || '').trim();

    let replyText = '';
    let subscriberRecord: ServerTelegramSubscriber | null = null;

    if (rawText.startsWith('/start') || rawText.startsWith('/subscribe')) {
      const startArg = rawText.replace(/^\/(start|subscribe)/i, '').trim();
      subscriberRecord = upsertAutoTelegramSubscriber({
        chatId,
        username: message.from?.username,
        firstName,
        lastName,
        status: 'active',
        startPayload: startArg,
      });

      replyText =
        `مرحباً بك يا <b>${firstName}</b> في البوت الرسمي لمنصة <b>تخرج دفعة التمريض 2027</b> 🩺🎓✨\n\n` +
        `✅ <b>تم تفعيل اشتراكك تلقائياً بنجاح!</b>\n` +
        `لا تحتاج إلى إدخال أو نسخ أي رمز يدوي — تم تسجيل معرف المحادثة الخاص بك (<code>${chatId}</code>) في قاعدة بيانات المنصة لتصلك الإعلانات والتنبيهات الرسمية فور صدورها.\n\n` +
        `📌 <b>نبذة عن البوت:</b>\n` +
        `يرسل هذا البوت إعلانات الدفعة، مواعيد حفلة السكراب (12/12/2026 — مسرح تفاحة)، والتنويهات المهمة من لجنة التنظيم.\n\n` +
        `⚙️ <b>أوامر التحكم السريعة:</b>\n` +
        `• /start — تفعيل أو إعادة تفعيل الاشتراك في الإشعارات\n` +
        `• /stop — إيقاف استلام الإشعارات في أي وقت\n` +
        `• /status — عرض حالة اشتراكك ومعرف المحادثة`;
    } else if (rawText.startsWith('/stop') || rawText.startsWith('/unsubscribe')) {
      subscriberRecord = upsertAutoTelegramSubscriber({
        chatId,
        username: message.from?.username,
        firstName,
        lastName,
        status: 'unsubscribed',
      });

      replyText =
        `🔕 <b>تم إيقاف اشتراكك في إشعارات بوت تخرج دفعة التمريض 2027 بنجاح.</b>\n\n` +
        `لن تصلك إشعارات جديدة حالياً. يمكنك إعادة تفعيل اشتراكك في أي وقت بضغطة واحدة عبر إرسال الأمر:\n` +
        `/start`;
    } else if (rawText.startsWith('/status')) {
      const currentSub = serverTelegramSubs.get(chatId);
      const isSubActive = !currentSub || currentSub.status === 'active';
      replyText =
        `📊 <b>حالة اشتراكك في بوت تخرج دفعة التمريض 2027:</b>\n\n` +
        `• الاسم: <b>${firstName} ${lastName}</b> ${username}\n` +
        `• معرف المحادثة (Chat ID): <code>${chatId}</code>\n` +
        `• الحالة: ${isSubActive ? '<b>مفعّل ونشط لاستلام الإشعارات ✅</b>' : '<b>متوقف مؤقتاً (أرسل /start للتفعيل) 🔕</b>'}`;
    } else if (rawText.startsWith('/help')) {
      replyText =
        `🩺 <b>مساعدة بوت تخرج دفعة التمريض 2027</b>\n\n` +
        `• يتم تفعيل اشتراكك تلقائياً بمجرد الضغط على /start دون الحاجة لنسخ أي رمز.\n` +
        `• لإيقاف الإشعارات أرسل: /stop\n` +
        `• لإعادة تفعيل الإشعارات أرسل: /start\n` +
        `• لعرض حالة اشتراكك أرسل: /status`;
    } else {
      // Any message from a user who hasn't unsubscribed ensures they are registered
      const existing = serverTelegramSubs.get(chatId);
      if (!existing) {
        subscriberRecord = upsertAutoTelegramSubscriber({
          chatId,
          username: message.from?.username,
          firstName,
          lastName,
          status: 'active',
        });
      }
      replyText =
        `أهلاً بك يا <b>${firstName}</b> في بوت تخرج دفعة التمريض 2027 🩺🎓\n` +
        `حالة اشتراكك في الإشعارات: <b>مفعّل تلقائياً ✅</b>\n` +
        `• لإيقاف الإشعارات أرسل: /stop\n` +
        `• لإعادة التفعيل أرسل: /start`;
    }

    if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN' && replyText) {
      await sendSingleTelegramMessageWithRetry(botToken, chatId, replyText, 'HTML', 1);
    }

    return subscriberRecord;
  }

  // 6.1 Check Telegram Bot Status (Never exposes TELEGRAM_BOT_TOKEN to client)
  app.get('/api/telegram/status', async (_req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      res.json({
        configured: false,
        hasSecretToken: Boolean(webhookSecret),
        autoSubscribersCount: serverTelegramSubs.size,
        messageArabic:
          'لم يتم ضبط متغير البيئة TELEGRAM_BOT_TOKEN على الخادم بعد. أضف التوكن من @BotFather في إعدادات البيئة (Environment Variables) لتفعيل الإرسال الفوري.',
      });
      return;
    }

    try {
      const [meRes, whRes] = await Promise.all([
        fetch(`https://api.telegram.org/bot${botToken}/getMe`).then((r) => r.json()),
        fetch(`https://api.telegram.org/bot${botToken}/getWebhookInfo`).then((r) => r.json()),
      ]);

      if (!meRes?.ok) {
        res.json({
          configured: false,
          hasSecretToken: Boolean(webhookSecret),
          autoSubscribersCount: serverTelegramSubs.size,
          messageArabic: `توكن بوت Telegram غير صالح أو مرفوض من خوادم تيليجرام (${meRes?.description || 'Unauthorized'}).`,
        });
        return;
      }

      // If no webhook is currently active, opportunistically poll getUpdates so /start & /stop work out-of-the-box!
      const activeWebhookUrl = whRes?.result?.url || '';
      if (!activeWebhookUrl) {
        try {
          const offsetParam =
            lastProcessedTelegramUpdateId > 0
              ? `?offset=${lastProcessedTelegramUpdateId + 1}&timeout=1`
              : '?timeout=1';
          const updatesRes: any = await fetch(
            `https://api.telegram.org/bot${botToken}/getUpdates${offsetParam}`
          ).then((r) => r.json());
          if (updatesRes?.ok && Array.isArray(updatesRes.result)) {
            for (const upd of updatesRes.result) {
              if (upd.update_id > lastProcessedTelegramUpdateId) {
                lastProcessedTelegramUpdateId = upd.update_id;
              }
              await processIncomingTelegramUpdate(upd, botToken);
            }
          }
        } catch {
          // ignore polling fallback errors
        }
      }

      res.json({
        configured: true,
        botUsername: meRes.result?.username || '',
        botFirstName: meRes.result?.first_name || 'بوت دفعة التمريض 2027',
        webhookUrl: activeWebhookUrl,
        pendingUpdateCount: whRes?.result?.pending_update_count || 0,
        hasSecretToken: Boolean(webhookSecret),
        autoSubscribersCount: serverTelegramSubs.size,
        subscribers: Array.from(serverTelegramSubs.values()),
        messageArabic: `البوت متصل بنجاح (@${meRes.result?.username || 'Nursing2027Bot'}).`,
      });
    } catch (err: any) {
      res.json({
        configured: true,
        hasSecretToken: Boolean(webhookSecret),
        autoSubscribersCount: serverTelegramSubs.size,
        subscribers: Array.from(serverTelegramSubs.values()),
        messageArabic: `تم العثور على TELEGRAM_BOT_TOKEN، ولكن تعذر التحقق اللحظي من خادم Telegram: ${err?.message || ''}`,
      });
    }
  });

  // 6.1b Fetch & Sync Auto-Registered Telegram Subscribers (/start & /stop)
  app.get('/api/telegram/subscribers', async (_req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
      try {
        const whRes: any = await fetch(
          `https://api.telegram.org/bot${botToken}/getWebhookInfo`
        ).then((r) => r.json());
        if (!whRes?.result?.url) {
          const offsetParam =
            lastProcessedTelegramUpdateId > 0
              ? `?offset=${lastProcessedTelegramUpdateId + 1}&timeout=1`
              : '?timeout=1';
          const updatesRes: any = await fetch(
            `https://api.telegram.org/bot${botToken}/getUpdates${offsetParam}`
          ).then((r) => r.json());
          if (updatesRes?.ok && Array.isArray(updatesRes.result)) {
            for (const upd of updatesRes.result) {
              if (upd.update_id > lastProcessedTelegramUpdateId) {
                lastProcessedTelegramUpdateId = upd.update_id;
              }
              await processIncomingTelegramUpdate(upd, botToken);
            }
          }
        }
      } catch {
        // ignore
      }
    }
    res.json({
      ok: true,
      subscribers: Array.from(serverTelegramSubs.values()),
    });
  });

  // 6.2 Register HTTPS Webhook URL with Telegram
  app.post('/api/telegram/set-webhook', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    const { webhookUrl } = req.body || {};

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      res.status(400).json({
        ok: false,
        message: 'يرجى إضافة TELEGRAM_BOT_TOKEN في متغيرات البيئة أولاً.',
      });
      return;
    }

    const cleanUrl = String(webhookUrl || '').trim();
    if (!cleanUrl.startsWith('https://')) {
      res.status(400).json({
        ok: false,
        message: 'يجب أن يبدأ رابط الـ Webhook ببروتوكول https:// آمن.',
      });
      return;
    }

    try {
      const payload: Record<string, any> = {
        url: cleanUrl,
        allowed_updates: ['message', 'callback_query'],
      };
      if (webhookSecret) {
        payload.secret_token = webhookSecret;
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/setWebhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data: any = await tgRes.json();

      if (tgRes.ok && data?.ok) {
        res.json({
          ok: true,
          message: `تم تفعيل وربط الـ Webhook بنجاح على الرابط: ${cleanUrl}`,
        });
      } else {
        res.status(400).json({
          ok: false,
          message: `رفض خادم Telegram رابط الـ Webhook: ${data?.description || 'خطأ غير معروف'}`,
        });
      }
    } catch (e: any) {
      res.status(500).json({
        ok: false,
        message: `خطأ أثناء الاتصال بـ Telegram API: ${e?.message || ''}`,
      });
    }
  });

  // 6.3 Send Targeted Telegram Messages (Batched + Photo/Link Support + Retry-Failed Tracking)
  app.post('/api/telegram/send', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const {
      chatIds = [],
      text = '',
      imageUrl = '',
      linkUrl = '',
      parseMode = 'HTML',
      idempotencyKey = '',
    } = req.body || {};

    const targetIds: string[] = Array.isArray(chatIds)
      ? Array.from(new Set(chatIds.map((c: any) => String(c || '').trim()).filter(Boolean)))
      : [];

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      res.status(503).json({
        ok: false,
        sentCount: 0,
        failedCount: targetIds.length,
        successfulChatIds: [],
        failedChatIds: targetIds,
        blockedChatIds: [],
        message:
          'متغير البيئة TELEGRAM_BOT_TOKEN غير مهيأ على الخادم بعد. تم حفظ الإعلان وسجل الإرسال مع إمكانية إعادة المحاولة لاحقاً.',
      });
      return;
    }

    const cleanText = String(text || '').trim();
    if (!cleanText || targetIds.length === 0) {
      res.status(400).json({
        ok: false,
        sentCount: 0,
        failedCount: 0,
        successfulChatIds: [],
        failedChatIds: [],
        blockedChatIds: [],
        message: 'لا توجد قائمة مستلمين صالحة أو نص رسالة للإرسال.',
      });
      return;
    }

    // Check Idempotency Key (prevent duplicate sends within 10 minutes)
    if (idempotencyKey && dispatchedIdempotencyKeys.has(idempotencyKey)) {
      const cached = dispatchedIdempotencyKeys.get(idempotencyKey)!;
      if (Date.now() - cached.timestamp < 10 * 60 * 1000) {
        res.json({
          ok: true,
          deduplicated: true,
          sentCount: cached.sentCount,
          failedCount: cached.failedCount,
          successfulChatIds: cached.successfulChatIds,
          failedChatIds: cached.failedChatIds,
          blockedChatIds: cached.blockedChatIds,
          message: 'تم منع تكرار الإرسال بنفس مفتاح العملية (Idempotency Key).',
        });
        return;
      }
    }

    let sentCount = 0;
    let failedCount = 0;
    const successfulChatIds: string[] = [];
    const failedChatIds: string[] = [];
    const blockedChatIds: string[] = [];
    const errors: string[] = [];

    // Send in rate-limited batches of 20 messages to respect Telegram Bot API limits (30 msgs/sec)
    const BATCH_SIZE = 20;
    for (let i = 0; i < targetIds.length; i += BATCH_SIZE) {
      const batch = targetIds.slice(i, i + BATCH_SIZE);
      for (const chatId of batch) {
        const result = await sendSingleTelegramMessageWithRetry(
          botToken,
          chatId,
          cleanText,
          parseMode,
          1,
          { imageUrl, linkUrl }
        );
        if (result.ok) {
          sentCount++;
          successfulChatIds.push(chatId);
        } else {
          failedCount++;
          failedChatIds.push(chatId);
          if (result.isBlockedByUser) {
            blockedChatIds.push(chatId);
            const sub = serverTelegramSubs.get(chatId);
            if (sub) {
              sub.status = 'blocked_by_user';
              sub.notificationsEnabled = false;
              serverTelegramSubs.set(chatId, sub);
            }
          }
          if (result.errorDescription && errors.length < 3) {
            errors.push(`${chatId}: ${result.errorDescription}`);
          }
        }
      }
      if (i + BATCH_SIZE < targetIds.length) {
        await new Promise((r) => setTimeout(r, 850));
      }
    }

    if (blockedChatIds.length > 0) {
      saveServerTelegramSubscribers(serverTelegramSubs);
    }

    if (idempotencyKey) {
      dispatchedIdempotencyKeys.set(idempotencyKey, {
        sentCount,
        failedCount,
        successfulChatIds,
        failedChatIds,
        blockedChatIds,
        timestamp: Date.now(),
      });
    }

    res.json({
      ok: sentCount > 0,
      sentCount,
      failedCount,
      successfulChatIds,
      failedChatIds,
      blockedChatIds,
      errorSummary: errors.join(' | '),
      message: `تم الإرسال بنجاح إلى (${sentCount}) مشترك وفشل (${failedCount}).`,
    });
  });

  // 6.4 Telegram Bot Webhook Endpoint (/start, /stop, /help, /subscribe, /unsubscribe, /status)
  app.post('/api/telegram/webhook', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const expectedSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();

    if (expectedSecret) {
      const incomingSecret = String(
        req.headers['x-telegram-bot-api-secret-token'] || ''
      ).trim();
      if (incomingSecret !== expectedSecret) {
        res.status(401).json({ ok: false, error: 'Invalid Telegram Webhook Secret Token' });
        return;
      }
    }

    const update = req.body || {};
    const subRecord = await processIncomingTelegramUpdate(update, botToken);
    res.json({ ok: true, subscriber: subRecord });
  });

  // =========================================================================
  // API 7: FREE AI CENTER ENDPOINTS («مركز الذكاء الاصطناعي» — Server-Only Keys)
  // =========================================================================

  // 7.1 AI Health & Status Check
  app.get('/api/ai-center/status', async (req, res) => {
    try {
      const runLivePing = String(req.query.ping || '').toLowerCase() === 'true';
      const status = await getAICenterHealthAndStatus(runLivePing);
      res.json(status);
    } catch (err: any) {
      res.status(500).json({
        error: 'STATUS_CHECK_FAILED',
        message: err?.message || 'تعذر فحص حالة مزودات الذكاء الاصطناعي.',
      });
    }
  });

  // 7.2 AI Chat across the 6 Specialized Assistants (RBAC + PII Sanitized)
  app.post('/api/ai-center/chat', async (req, res) => {
    try {
      const {
        userId = 'anonymous',
        userRole = 'guest',
        isSuperAdmin = false,
        isModerator = false,
        canViewFinances = false,
        assistantId = 'admin_general',
        preferredProvider,
        prompt = '',
        anonymizedAggregates = {},
      } = req.body || {};

      const verifiedRole = normalizeBackendRole(userRole, isSuperAdmin, isModerator);
      if (verifiedRole === 'student' || verifiedRole === 'guest') {
        res.status(403).json({
          ok: false,
          errorCode: 'FORBIDDEN_STUDENT_OR_GUEST',
          replyText:
            'عذراً، مركز الذكاء الاصطناعي الإداري مخصص للمشرفين وإدارة الدفعة فقط ولا يُسمح للطلاب أو الزوار بالوصول إليه.',
        });
        return;
      }

      const result = await executeFreeAIRequest({
        userId: String(userId),
        role: verifiedRole,
        canViewFinances: Boolean(canViewFinances),
        assistantId: assistantId as AIAssistantId,
        preferredProvider: preferredProvider as AIProviderId | undefined,
        userPrompt: String(prompt || ''),
        anonymizedAggregates,
      });

      const httpCode = result.errorCode === 'FORBIDDEN_ROLE' ? 403 : result.errorCode === 'RATE_LIMITED' ? 429 : 200;
      res.status(httpCode).json(result);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        errorCode: 'INTERNAL_CHAT_ERROR',
        replyText: err?.message || 'حدث خطأ غير متوقع أثناء معالجة الطلب.',
      });
    }
  });

  // 7.3 Student List Parsing Preview (Assistant C — Preview Only, Never Writes to DB)
  app.post('/api/ai-center/parse-students', async (req, res) => {
    try {
      const {
        userRole = 'guest',
        isSuperAdmin = false,
        isModerator = false,
        rawListText = '',
        existingNormalizedNames = [],
        defaultTotalFeeIQD = 35000,
      } = req.body || {};

      const verifiedRole = normalizeBackendRole(userRole, isSuperAdmin, isModerator);
      const perm = verifyAssistantPermission({
        role: verifiedRole,
        assistantId: 'student_import',
      });

      if (!perm.allowed) {
        res.status(403).json({
          ok: false,
          errorCode: 'FORBIDDEN_ROLE',
          message: perm.reasonArabic || 'غير مصرح لك بتحليل واستيراد قوائم الطلاب.',
        });
        return;
      }

      const parsed = deterministicParseStudentListForPreview(
        String(rawListText || ''),
        Array.isArray(existingNormalizedNames) ? existingNormalizedNames : [],
        Number(defaultTotalFeeIQD) || 35000
      );

      res.json({
        ok: true,
        previewOnly: true,
        validItems: parsed.validItems,
        invalidLines: parsed.invalidLines,
        summaryArabic: parsed.summaryArabic,
      });
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        message: err?.message || 'تعذر تحليل قائمة الطلاب.',
      });
    }
  });

  // 7.4 Announcement Drafting (Assistant D — Requires Explicit Human Confirmation to Publish)
  app.post('/api/ai-center/draft-announcement', async (req, res) => {
    try {
      const {
        userId = 'admin',
        userRole = 'guest',
        isSuperAdmin = false,
        isModerator = false,
        preferredProvider,
        title = '',
        tone = 'friendly_iraqi',
        length = 'medium',
        audience = 'general',
        mainMessage = '',
        anonymizedAggregates = {},
      } = req.body || {};

      const verifiedRole = normalizeBackendRole(userRole, isSuperAdmin, isModerator);
      const result = await generateAnnouncementDraft({
        userId: String(userId),
        role: verifiedRole,
        preferredProvider: preferredProvider as AIProviderId | undefined,
        title: String(title || ''),
        tone,
        length,
        audience,
        mainMessage: String(mainMessage || ''),
        anonymizedAggregates,
      });

      if (!result.ok) {
        res.status(403).json(result);
        return;
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        draftTitle: '',
        draftContent: err?.message || 'تعذر إنشاء مسودة الإعلان.',
      });
    }
  });

  // 7.5 Financial Report Analysis (Assistant B — Deterministic Aggregates Explained by AI)
  app.post('/api/ai-center/analyze-financials', async (req, res) => {
    try {
      const {
        userId = 'admin',
        userRole = 'guest',
        isSuperAdmin = false,
        isModerator = false,
        canViewFinances = false,
        preferredProvider,
        customFocusQuestion = '',
        anonymizedAggregates = {},
      } = req.body || {};

      const verifiedRole = normalizeBackendRole(userRole, isSuperAdmin, isModerator);
      const focusPrompt =
        String(customFocusQuestion || '').trim() ||
        'حلّل الموقف المالي الموثق لحفلة السكراب وحفلة التخرج الرسمية، وقارن بينهما، ووضح المبالغ المستلمة والمتبقية ومقبوضات اليوم والأسبوع والشهر وتنبيهات التطابق المحاسبي.';

      const result = await executeFreeAIRequest({
        userId: String(userId),
        role: verifiedRole,
        canViewFinances: Boolean(canViewFinances),
        assistantId: 'smart_financial',
        preferredProvider: preferredProvider as AIProviderId | undefined,
        userPrompt: focusPrompt,
        anonymizedAggregates,
      });

      const httpCode = result.errorCode === 'FORBIDDEN_ROLE' ? 403 : 200;
      res.status(httpCode).json(result);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        replyText: err?.message || 'تعذر إجراء التحليل المالي.',
      });
    }
  });

  // 7.6 Administrative & Reporting Summaries (Assistant E & Assistant F)
  app.post('/api/ai-center/admin-summary', async (req, res) => {
    try {
      const {
        userId = 'admin',
        userRole = 'guest',
        isSuperAdmin = false,
        isModerator = false,
        canViewFinances = false,
        preferredProvider,
        reportPeriod = 'daily', // 'daily' | 'weekly' | 'monthly' | 'supervisor_brief'
        anonymizedAggregates = {},
      } = req.body || {};

      const verifiedRole = normalizeBackendRole(userRole, isSuperAdmin, isModerator);
      const assistantId: AIAssistantId =
        reportPeriod === 'supervisor_brief' ? 'supervisor_assistant' : 'reporting_assistant';

      const periodPrompt =
        reportPeriod === 'supervisor_brief'
          ? 'قدّم ملخصاً واضحاً للمشرف يشرح مسؤولياته المعتمدة، المهام المفتوحة، وإعلانات المشرفين الداخلية.'
          : reportPeriod === 'monthly'
          ? 'أعدّ تقريراً شهرياً شاملاً (آخر 30 يوماً) يوضح مقبوضات حفلة السكراب، الحفلة الرسمية، الطلاب المضافين، ونشاط المشرفين والإعلانات.'
          : reportPeriod === 'weekly'
          ? 'أعدّ تقريراً أسبوعياً (آخر 7 أيام) يوضح المبالغ المضافة، الطلاب الجدد، والعمليات الإدارية.'
          : 'أعدّ ملخصاً يومياً شاملاً لنشاط اليوم، المبالغ المضافة اليوم، المهام المعلقة، وحالة تسديد الدفعة.';

      const result = await executeFreeAIRequest({
        userId: String(userId),
        role: verifiedRole,
        canViewFinances: Boolean(canViewFinances),
        assistantId,
        preferredProvider: preferredProvider as AIProviderId | undefined,
        userPrompt: periodPrompt,
        anonymizedAggregates,
      });

      const httpCode = result.errorCode === 'FORBIDDEN_ROLE' ? 403 : 200;
      res.status(httpCode).json(result);
    } catch (err: any) {
      res.status(500).json({
        ok: false,
        replyText: err?.message || 'تعذر إنشاء التقرير الإداري.',
      });
    }
  });

  // =========================================================================
  // Vite Middleware (Development) or Static Serving (Production)
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();


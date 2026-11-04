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
  // Automatic /start Welcome + Interactive Buttons + /help /stop /news +
  // One-Click Website Deep-Link Role Verification + 3-Tier Queued Dispatch
  // =========================================================================
  const TELEGRAM_SUBS_FILE = path.join(process.cwd(), '.telegram-subscribers.json');
  const TELEGRAM_TOKENS_FILE = path.join(process.cwd(), '.telegram-link-tokens.json');
  const TELEGRAM_ANNS_CACHE_FILE = path.join(process.cwd(), '.telegram-announcements.json');
  const TELEGRAM_DELIVERIES_FILE = path.join(process.cwd(), '.telegram-deliveries.json');

  interface ServerTelegramSubscriber {
    id: string;
    chatId: string;
    telegramUsername?: string;
    telegramFirstName?: string;
    invitedUsername?: string;
    inviteToken?: string;
    inviteStatus?: 'pending_invite' | 'active' | 'suspended' | 'revoked';
    canViewFinancialDetails?: boolean;
    canEditPayments?: boolean;
    lastActivityAt?: string;
    userId: string;
    studentId?: string;
    studentNumber?: number;
    fullName: string;
    role: 'public' | 'student' | 'supervisor' | 'admin';
    isVerifiedRole: boolean;
    roleVerifiedByAdmin: boolean;
    autoSubscribedViaStart: boolean;
    welcomeSentAt?: string;
    status: 'active' | 'unsubscribed' | 'blocked_by_user';
    notificationsEnabled: boolean;
    linkedAt: string;
    updatedAt: string;
  }

  interface ServerTelegramLinkToken {
    token: string;
    userId: string;
    fullName: string;
    role: 'student' | 'supervisor' | 'admin';
    invitedUsername?: string;
    canViewFinancialDetails?: boolean;
    canEditPayments?: boolean;
    studentId?: string;
    studentNumber?: number;
    createdAt: string;
    expiresAt: string;
    used: boolean;
    usedByChatId?: string;
    usedAt?: string;
  }

  interface CachedBotAnnouncement {
    id: string;
    title: string;
    content: string;
    publishDate: string;
    publishTime?: string;
    publisherName?: string;
    audienceType: 'general' | 'students' | 'supervisors';
    linkUrl?: string;
  }

  const DEFAULT_SITE_URL =
    (process.env.APP_URL || process.env.URL || 'https://ais-pre-pm3yp2vmrk72cahxodxeok-707371680970.europe-west1.run.app').replace(/\/$/, '');

  let cachedBotUsername = (process.env.TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();
  let lastProcessedTelegramUpdateId = 0;
  const processedWebhookUpdateIds = new Set<number>();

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

  function loadServerTelegramTokens(): Map<string, ServerTelegramLinkToken> {
    const map = new Map<string, ServerTelegramLinkToken>();
    try {
      if (fs.existsSync(TELEGRAM_TOKENS_FILE)) {
        const raw = fs.readFileSync(TELEGRAM_TOKENS_FILE, 'utf-8');
        const list = JSON.parse(raw);
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item && item.token) {
              map.set(String(item.token), item);
            }
          }
        }
      }
    } catch {
      // ignore
    }
    return map;
  }

  function saveServerTelegramTokens(map: Map<string, ServerTelegramLinkToken>) {
    try {
      const list = Array.from(map.values()).slice(-500);
      fs.writeFileSync(TELEGRAM_TOKENS_FILE, JSON.stringify(list, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  function loadCachedBotAnnouncements(): CachedBotAnnouncement[] {
    try {
      if (fs.existsSync(TELEGRAM_ANNS_CACHE_FILE)) {
        const raw = fs.readFileSync(TELEGRAM_ANNS_CACHE_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'ann-2027-general-1',
        title: 'انطلاق التحضيرات الرسمية لحفل تخرج دفعة التمريض 2027 🎓🩺',
        content:
          'نرحب بجميع زملائنا وضيوفنا في البوابة الرقمية لتنظيم شؤون تخرج دفعة التمريض 2027. يمكنكم متابعة العد التنازلي لحفلة السكراب (12/12/2026)، معرض الصور، ومكتبة أغاني التخرج.',
        publishDate: '2026-10-28',
        publishTime: '10:00',
        publisherName: 'اللجنة التنظيمية العليا — دفعة 2027',
        audienceType: 'general',
      },
    ];
  }

  function saveCachedBotAnnouncements(list: CachedBotAnnouncement[]) {
    try {
      fs.writeFileSync(TELEGRAM_ANNS_CACHE_FILE, JSON.stringify(list.slice(0, 30), null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  function loadDeliveredAnnouncementMap(): Map<string, Set<string>> {
    const map = new Map<string, Set<string>>();
    try {
      if (fs.existsSync(TELEGRAM_DELIVERIES_FILE)) {
        const raw = fs.readFileSync(TELEGRAM_DELIVERIES_FILE, 'utf-8');
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          for (const [annId, arr] of Object.entries(obj)) {
            if (Array.isArray(arr)) {
              map.set(annId, new Set(arr.map((x) => String(x))));
            }
          }
        }
      }
    } catch {
      // ignore
    }
    return map;
  }

  function saveDeliveredAnnouncementMap(map: Map<string, Set<string>>) {
    try {
      const obj: Record<string, string[]> = {};
      for (const [annId, set] of map.entries()) {
        obj[annId] = Array.from(set);
      }
      fs.writeFileSync(TELEGRAM_DELIVERIES_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  const serverTelegramSubs = loadServerTelegramSubscribers();
  const serverTelegramTokens = loadServerTelegramTokens();
  let cachedBotAnnouncements = loadCachedBotAnnouncements();
  const deliveredAnnouncementChats = loadDeliveredAnnouncementMap();

  function getBotInteractiveInlineKeyboard(siteUrl = DEFAULT_SITE_URL) {
    return {
      inline_keyboard: [
        [
          { text: '📢 آخر الإعلانات', callback_data: 'bot_latest_news' },
          { text: '📅 مواعيد الحفلات', callback_data: 'bot_events_schedule' },
        ],
        [
          { text: '🎵 أغاني التخرج', callback_data: 'bot_graduation_songs' },
          { text: '📸 معرض الصور', callback_data: 'bot_photo_gallery' },
        ],
        [
          { text: '🌐 زيارة الموقع', url: siteUrl },
          { text: '🔕 إيقاف الإشعارات', callback_data: 'bot_stop_notifications' },
        ],
      ],
    };
  }

  function buildOfficialWelcomeHtml(linkedAccountNotice?: string): string {
    const baseWelcome =
      `🎓 <b>أهلاً وسهلاً بك في بوت تخرج دفعة التمريض 2027</b>\n\n` +
      `يسعدنا انضمامك إلينا ❤️\n\n` +
      `من هنا تصلك آخر أخبار وفعاليات التخرج:\n\n` +
      `📢 الإعلانات والتنويهات المهمة\n` +
      `📅 مواعيد الحفلات والفعاليات\n` +
      `🎵 أغاني التخرج\n` +
      `📸 أخبار معرض الصور\n\n` +
      `نتمنى لكم رحلة تخرج مليئة بالنجاح والذكريات الجميلة.\n\n` +
      `🎓 <b>تخرج طلاب معهد التمريض 2027</b>`;

    if (linkedAccountNotice) {
      return `${baseWelcome}\n\n${linkedAccountNotice}`;
    }
    return baseWelcome;
  }

  function buildLatestAnnouncementsHtml(subscriber?: ServerTelegramSubscriber | null): string {
    const allowedAudiences = new Set<string>(['general']);
    if (subscriber?.isVerifiedRole && subscriber.role === 'student') {
      allowedAudiences.add('students');
    } else if (
      subscriber?.roleVerifiedByAdmin &&
      (subscriber.role === 'supervisor' || subscriber.role === 'admin')
    ) {
      allowedAudiences.add('students');
      allowedAudiences.add('supervisors');
    }

    const visible = cachedBotAnnouncements
      .filter((a) => allowedAudiences.has(a.audienceType || 'general'))
      .slice(0, 4);

    if (visible.length === 0) {
      return (
        `📢 <b>آخر الإعلانات — تخرج دفعة التمريض 2027</b>\n\n` +
        `لا توجد إعلانات منشورة حالياً. ستصلك الإشعارات هنا فور نشر أي إعلان جديد من الإدارة.`
      );
    }

    const itemsText = visible
      .map((a, idx) => {
        const badge =
          a.audienceType === 'supervisors'
            ? '🛡️ [إعلان المشرفين]'
            : a.audienceType === 'students'
            ? '🎓 [إعلان الطلاب]'
            : '🌐 [إعلان عام]';
        return (
          `${idx + 1}. ${badge} <b>${a.title}</b>\n` +
          `${a.content}\n` +
          `📅 <i>${a.publishDate}${a.publishTime ? ` (${a.publishTime})` : ''}</i>`
        );
      })
      .join('\n\n━━━━━━━━━━━━━━\n\n');

    return `📢 <b>آخر الإعلانات المنشورة — تخرج دفعة التمريض 2027</b>\n\n${itemsText}`;
  }

  function buildEventsScheduleHtml(): string {
    return (
      `📅 <b>مواعيد الحفلات والفعاليات — تخرج دفعة التمريض 2027</b>\n\n` +
      `🩺 <b>1. فعالية حفلة السكراب (Scrub Party):</b>\n` +
      `• <b>التاريخ:</b> السبت 12 / 12 / 2026\n` +
      `• <b>التوقيت:</b> الساعة 09:00 صباحاً\n` +
      `• <b>المكان:</b> مسرح تفاحة المصور — بغداد\n` +
      `• <b>التصوير الرسمي:</b> المصور باقر حسن\n` +
      `• <b>الزي المعتمد:</b> السكراب الطبي المعتمد للدفعة\n\n` +
      `🎓 <b>2. حفل التخرج الرسمي (Official Graduation 2027):</b>\n` +
      `• سيتم الإعلان عن الموعد والمكان النهائي عبر الموقع الرسمي وهذا البوت فور اعتماده من اللجنة التنظيمية.\n\n` +
      `✨ يمكنك متابعة العد التنازلي اللحظي عبر الموقع الرسمي.`
    );
  }

  function buildGraduationSongsHtml(): string {
    return (
      `🎵 <b>مكتبة أغاني التخرج — دفعة التمريض 2027</b>\n\n` +
      `استمع إلى أجمل أغاني وأناشيد التخرج المخصصة لدفعة التمريض 2027 مباشرة عبر المشغل الصوتي الفاخر في الموقع:\n\n` +
      `• تشغيل مباشر بجودة عالية مع إمكانية التحميل\n` +
      `• قوائم مصنفة: أغاني التخرج، أجواء الحفل، الأناشيد، والإيقاعات الحماسية\n\n` +
      `اضغط على الزر أدناه لفتح مكتبة الأغاني في الموقع 👇`
    );
  }

  function buildPhotoGalleryHtml(): string {
    return (
      `📸 <b>معرض الصور والذكريات — دفعة التمريض 2027</b>\n\n` +
      `تابع ألبومات صور حفلة السكراب، لقطات فريق التنظيم، بوسترات التخرج، واستوديو ترندات التخرج بالذكاء الاصطناعي (AI):\n\n` +
      `• ألبومات عالية الدقة قابلة للتحميل\n` +
      `• إمكانية مشاركة صورك التذكارية لاعتمادها في المعرض العام\n\n` +
      `اضغط على الزر أدناه لفتح معرض الصور في الموقع 👇`
    );
  }

  function upsertTelegramSubscriberFromBot(params: {
    chatId: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    status: 'active' | 'unsubscribed' | 'blocked_by_user';
    startPayload?: string;
    markWelcomeSent?: boolean;
  }): {
    subscriber: ServerTelegramSubscriber;
    linkedTokenRecord?: ServerTelegramLinkToken;
    tokenError?: string;
    wasNewlySubscribedOrReactivated: boolean;
  } {
    const cleanChatId = String(params.chatId).trim();
    const existing = serverTelegramSubs.get(cleanChatId);
    const nowIso = new Date().toISOString();
    const displayFullName =
      [params.firstName, params.lastName].filter(Boolean).join(' ').trim() ||
      existing?.fullName ||
      (params.username ? `@${params.username.replace(/^@/, '')}` : `مشترك تيليجرام #${cleanChatId.slice(-4)}`);

    let linkedTokenRecord: ServerTelegramLinkToken | undefined;
    let tokenError: string | undefined;

    const cleanIncomingUsername = (params.username || '').replace(/^@/, '').trim().toLowerCase();

    // Check if startPayload contains a Deep-Link Token (e.g., LINK_<hex>, SUP_<hex>, or NUR-...)
    const rawPayload = String(params.startPayload || '').trim();
    if (
      rawPayload &&
      (rawPayload.startsWith('LINK_') ||
        rawPayload.startsWith('SUP_') ||
        rawPayload.startsWith('NUR-'))
    ) {
      const tokenCandidate = serverTelegramTokens.get(rawPayload);
      if (!tokenCandidate) {
        tokenError =
          'رمز الربط غير صالح أو منتهي الصلاحية. يرجى الضغط على «ربط حسابي بتيليجرام» أو رابط دعوة المشرف من داخل الموقع مجدداً.';
      } else if (tokenCandidate.used && tokenCandidate.usedByChatId !== cleanChatId) {
        tokenError =
          'تم استخدام رابط الربط هذا مسبقاً. يرجى توليد رابط ربط جديد من داخل الموقع.';
      } else if (new Date(tokenCandidate.expiresAt).getTime() < Date.now()) {
        tokenError =
          'انتهت صلاحية رابط الربط المؤقت. يرجى توليد رابط جديد من داخل الموقع.';
      } else if (
        tokenCandidate.invitedUsername &&
        cleanIncomingUsername &&
        tokenCandidate.invitedUsername.toLowerCase() !== cleanIncomingUsername
      ) {
        tokenError = `رابط دعوة المشرف هذا مخصص للمعرف (@${tokenCandidate.invitedUsername}) فقط ولا يطابق معرفك الحالي (@${cleanIncomingUsername}).`;
      } else {
        tokenCandidate.used = true;
        tokenCandidate.usedByChatId = cleanChatId;
        tokenCandidate.usedAt = nowIso;
        serverTelegramTokens.set(rawPayload, tokenCandidate);
        saveServerTelegramTokens(serverTelegramTokens);
        linkedTokenRecord = tokenCandidate;
      }
    }

    // Also check if user started the bot without payload, but their @username matches an active pending supervisor invite token (SUP_...)
    if (!linkedTokenRecord && cleanIncomingUsername) {
      for (const [tokKey, tokVal] of serverTelegramTokens.entries()) {
        if (
          tokKey.startsWith('SUP_') &&
          !tokVal.used &&
          tokVal.invitedUsername &&
          tokVal.invitedUsername.toLowerCase() === cleanIncomingUsername &&
          new Date(tokVal.expiresAt).getTime() > Date.now()
        ) {
          tokVal.used = true;
          tokVal.usedByChatId = cleanChatId;
          tokVal.usedAt = nowIso;
          serverTelegramTokens.set(tokKey, tokVal);
          saveServerTelegramTokens(serverTelegramTokens);
          linkedTokenRecord = tokVal;
          break;
        }
      }
    }

    const wasNewlySubscribedOrReactivated =
      !existing ||
      existing.status !== 'active' ||
      !existing.welcomeSentAt ||
      Boolean(linkedTokenRecord);

    // Determine verified role:
    // - If a valid deep-link or supervisor invite token was just redeemed, bind to the user's true database role & permissions!
    // - Else if existing record already had a verified role, preserve it.
    // - Otherwise, anonymous /start users are registered strictly as 'public' (مشترك عام فقط)
    let resolvedRole: 'public' | 'student' | 'supervisor' | 'admin' = 'public';
    let isVerifiedRole = false;
    let roleVerifiedByAdmin = false;
    let resolvedUserId = existing?.userId || `tg-public-${cleanChatId}`;
    let resolvedFullName = displayFullName;
    let resolvedStudentId = existing?.studentId;
    let resolvedStudentNumber = existing?.studentNumber;
    let autoSubscribedViaStart = existing ? existing.autoSubscribedViaStart : true;
    let canViewFinancialDetails = Boolean(existing?.canViewFinancialDetails);
    let canEditPayments = Boolean(existing?.canEditPayments);
    let inviteStatus: ServerTelegramSubscriber['inviteStatus'] =
      existing?.inviteStatus || 'active';
    let invitedUsername = existing?.invitedUsername;
    let inviteToken = existing?.inviteToken;

    if (linkedTokenRecord) {
      resolvedRole = linkedTokenRecord.role;
      isVerifiedRole = true;
      roleVerifiedByAdmin =
        linkedTokenRecord.role === 'supervisor' || linkedTokenRecord.role === 'admin';
      resolvedUserId = linkedTokenRecord.userId;
      resolvedFullName = linkedTokenRecord.fullName || displayFullName;
      resolvedStudentId = linkedTokenRecord.studentId;
      resolvedStudentNumber = linkedTokenRecord.studentNumber;
      autoSubscribedViaStart = false;
      inviteStatus = 'active';
      invitedUsername = linkedTokenRecord.invitedUsername || invitedUsername;
      inviteToken = linkedTokenRecord.token;
      if (linkedTokenRecord.canViewFinancialDetails !== undefined) {
        canViewFinancialDetails = Boolean(linkedTokenRecord.canViewFinancialDetails);
      }
      if (linkedTokenRecord.canEditPayments !== undefined) {
        canEditPayments = Boolean(linkedTokenRecord.canEditPayments);
      }
    } else if (existing?.isVerifiedRole || existing?.roleVerifiedByAdmin) {
      resolvedRole = existing.role;
      isVerifiedRole = true;
      roleVerifiedByAdmin = Boolean(existing.roleVerifiedByAdmin);
      resolvedUserId = existing.userId;
      resolvedFullName = existing.fullName || displayFullName;
    }

    const record: ServerTelegramSubscriber = {
      id: existing?.id || `tg-sub-${cleanChatId}`,
      chatId: cleanChatId,
      telegramUsername: params.username?.replace(/^@/, '') || existing?.telegramUsername,
      telegramFirstName: params.firstName || existing?.telegramFirstName || 'مشترك الدفعة',
      invitedUsername,
      inviteToken,
      inviteStatus,
      canViewFinancialDetails,
      canEditPayments,
      lastActivityAt: nowIso,
      userId: resolvedUserId,
      studentId: resolvedStudentId,
      studentNumber: resolvedStudentNumber,
      fullName: resolvedFullName,
      role: resolvedRole,
      isVerifiedRole,
      roleVerifiedByAdmin,
      autoSubscribedViaStart,
      welcomeSentAt: params.markWelcomeSent
        ? nowIso
        : existing?.welcomeSentAt,
      status: params.status,
      notificationsEnabled: params.status === 'active',
      linkedAt: existing?.linkedAt || nowIso,
      updatedAt: nowIso,
    };

    serverTelegramSubs.set(cleanChatId, record);
    saveServerTelegramSubscribers(serverTelegramSubs);
    return {
      subscriber: record,
      linkedTokenRecord,
      tokenError,
      wasNewlySubscribedOrReactivated,
    };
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
    options?: {
      imageUrl?: string;
      linkUrl?: string;
      customReplyMarkup?: Record<string, any>;
    }
  ): Promise<{ ok: boolean; isBlockedByUser: boolean; errorDescription?: string }> {
    const cleanImageUrl = String(options?.imageUrl || '').trim();
    const cleanLinkUrl = String(options?.linkUrl || '').trim();

    const replyMarkup =
      options?.customReplyMarkup ||
      (cleanLinkUrl && cleanLinkUrl.startsWith('http')
        ? {
            inline_keyboard: [
              [
                {
                  text: '🔗 فتح الإعلان في الموقع الرسمي',
                  url: cleanLinkUrl,
                },
              ],
              [
                {
                  text: '🌐 زيارة موقع تخرج التمريض 2027',
                  url: DEFAULT_SITE_URL,
                },
              ],
            ],
          }
        : undefined);

    // If a valid https image URL is attached and caption fits within Telegram limits, try sendPhoto first
    if (cleanImageUrl.startsWith('https://') && text.length <= 1020) {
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
    if (!update) return null;

    // Prevent duplicate processing of the same Telegram update_id
    const updateId = Number(update.update_id);
    if (updateId && processedWebhookUpdateIds.has(updateId)) {
      return null;
    }
    if (updateId) {
      processedWebhookUpdateIds.add(updateId);
      if (processedWebhookUpdateIds.size > 1000) {
        const firstId = processedWebhookUpdateIds.values().next().value;
        if (firstId !== undefined) processedWebhookUpdateIds.delete(firstId);
      }
    }

    const coverImageUrl =
      (process.env.TELEGRAM_BOT_COVER_URL || '').trim() ||
      `${DEFAULT_SITE_URL}/assets/luxury-hero-scene.png`;

    // 1. Handle Interactive Button Clicks (callback_query)
    if (update.callback_query) {
      const cb = update.callback_query;
      const cbId = cb.id;
      const chatId = String(cb.message?.chat?.id || cb.from?.id || '');
      const data = String(cb.data || '').trim();

      if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN' && cbId) {
        fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callback_query_id: cbId }),
        }).catch(() => {});
      }

      if (!chatId || !botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
        return null;
      }

      const existingSub = serverTelegramSubs.get(chatId);

      if (data === 'bot_latest_news') {
        const newsHtml = buildLatestAnnouncementsHtml(existingSub);
        await sendSingleTelegramMessageWithRetry(botToken, chatId, newsHtml, 'HTML', 1, {
          customReplyMarkup: {
            inline_keyboard: [
              [{ text: '🌐 فتح جميع الإعلانات في الموقع', url: `${DEFAULT_SITE_URL}/#announcements` }],
              [{ text: '🔙 القائمة الرئيسية', callback_data: 'bot_main_menu' }],
            ],
          },
        });
      } else if (data === 'bot_events_schedule') {
        const eventsHtml = buildEventsScheduleHtml();
        await sendSingleTelegramMessageWithRetry(botToken, chatId, eventsHtml, 'HTML', 1, {
          customReplyMarkup: {
            inline_keyboard: [
              [{ text: '⏳ متابعة العد التنازلي في الموقع', url: DEFAULT_SITE_URL }],
              [{ text: '🔙 القائمة الرئيسية', callback_data: 'bot_main_menu' }],
            ],
          },
        });
      } else if (data === 'bot_graduation_songs') {
        const songsHtml = buildGraduationSongsHtml();
        await sendSingleTelegramMessageWithRetry(botToken, chatId, songsHtml, 'HTML', 1, {
          customReplyMarkup: {
            inline_keyboard: [
              [{ text: '🎵 فتح مكتبة أغاني التخرج', url: `${DEFAULT_SITE_URL}/#music` }],
              [{ text: '🔙 القائمة الرئيسية', callback_data: 'bot_main_menu' }],
            ],
          },
        });
      } else if (data === 'bot_photo_gallery') {
        const galleryHtml = buildPhotoGalleryHtml();
        await sendSingleTelegramMessageWithRetry(botToken, chatId, galleryHtml, 'HTML', 1, {
          customReplyMarkup: {
            inline_keyboard: [
              [{ text: '📸 فتح معرض الصور في الموقع', url: `${DEFAULT_SITE_URL}/#gallery` }],
              [{ text: '🔙 القائمة الرئيسية', callback_data: 'bot_main_menu' }],
            ],
          },
        });
      } else if (data === 'bot_stop_notifications') {
        const { subscriber } = upsertTelegramSubscriberFromBot({
          chatId,
          username: cb.from?.username,
          firstName: cb.from?.first_name,
          lastName: cb.from?.last_name,
          status: 'unsubscribed',
        });
        await sendSingleTelegramMessageWithRetry(
          botToken,
          chatId,
          `🔕 <b>تم إيقاف الإشعارات مؤقتاً بناءً على طلبك.</b>\n\nيمكنك إعادة تفعيل الاشتراك في أي وقت بإرسال الأمر /start أو الضغط على الزر أدناه:`,
          'HTML',
          1,
          {
            customReplyMarkup: {
              inline_keyboard: [
                [{ text: '🔔 إعادة تفعيل الإشعارات', callback_data: 'bot_reactivate_notifications' }],
                [{ text: '🌐 زيارة الموقع', url: DEFAULT_SITE_URL }],
              ],
            },
          }
        );
        return subscriber;
      } else if (data === 'bot_reactivate_notifications' || data === 'bot_main_menu') {
        const { subscriber } = upsertTelegramSubscriberFromBot({
          chatId,
          username: cb.from?.username,
          firstName: cb.from?.first_name,
          lastName: cb.from?.last_name,
          status: 'active',
          markWelcomeSent: true,
        });
        const welcomeHtml = buildOfficialWelcomeHtml();
        await sendSingleTelegramMessageWithRetry(botToken, chatId, welcomeHtml, 'HTML', 1, {
          imageUrl: coverImageUrl,
          customReplyMarkup: getBotInteractiveInlineKeyboard(DEFAULT_SITE_URL),
        });
        return subscriber;
      }

      return existingSub || null;
    }

    // 2. Handle Text Commands (/start, /help, /stop, /news)
    const message = update?.message || update?.edited_message;
    if (!message || !message.chat?.id) return null;

    const chatId = String(message.chat.id);
    const firstName = message.from?.first_name || 'زميلنا العزيز';
    const lastName = message.from?.last_name || '';
    const rawText = String(message.text || '').trim();

    if (!rawText) return null;

    let subscriberRecord: ServerTelegramSubscriber | null = null;

    if (rawText.startsWith('/start') || rawText.startsWith('/subscribe')) {
      const startArg = rawText.replace(/^\/(start|subscribe)/i, '').trim();
      const {
        subscriber,
        linkedTokenRecord,
        tokenError,
        wasNewlySubscribedOrReactivated,
      } = upsertTelegramSubscriberFromBot({
        chatId,
        username: message.from?.username,
        firstName,
        lastName,
        status: 'active',
        startPayload: startArg,
        markWelcomeSent: true,
      });
      subscriberRecord = subscriber;

      let linkedNotice = '';
      if (linkedTokenRecord) {
        const roleLabel =
          linkedTokenRecord.role === 'admin'
            ? 'مدير النظام (Admin)'
            : linkedTokenRecord.role === 'supervisor'
            ? 'مشرف موثق (Supervisor)'
            : 'طالب مسجل في الدفعة (Student)';
        linkedNotice =
          `✅ <b>تم ربط حسابك بالموقع بنجاح!</b>\n` +
          `👤 الاسم: <b>${linkedTokenRecord.fullName}</b>\n` +
          `🛡️ الفئة المعتمدة: <b>${roleLabel}</b>`;
      } else if (tokenError) {
        linkedNotice = `⚠️ <b>تنبيه ربط الحساب:</b> ${tokenError}`;
      } else if (!subscriber.isVerifiedRole) {
        linkedNotice =
          `ℹ️ <b>حالة الاشتراك:</b> مشترك عام (تصلك الإعلانات العامة).\n` +
          `🔗 لاستلام الإعلانات الخاصة بالطلاب أو المشرفين، اضغط على زر <b>«ربط حسابي بتيليجرام»</b> من داخل حسابك في الموقع.`;
      }

      // Send welcome message when starting/reactivating subscription or linking account
      if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
        if (wasNewlySubscribedOrReactivated || rawText.startsWith('/start')) {
          const welcomeHtml = buildOfficialWelcomeHtml(linkedNotice);
          await sendSingleTelegramMessageWithRetry(botToken, chatId, welcomeHtml, 'HTML', 1, {
            imageUrl: coverImageUrl,
            customReplyMarkup: getBotInteractiveInlineKeyboard(DEFAULT_SITE_URL),
          });
        }
      }
      return subscriberRecord;
    }

    if (rawText.startsWith('/stop') || rawText.startsWith('/unsubscribe')) {
      const { subscriber } = upsertTelegramSubscriberFromBot({
        chatId,
        username: message.from?.username,
        firstName,
        lastName,
        status: 'unsubscribed',
      });
      subscriberRecord = subscriber;

      if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
        const stopHtml =
          `🔕 <b>تم إيقاف الإشعارات مؤقتاً بنجاح.</b>\n\n` +
          `لن تصلك إشعارات جديدة حالياً. يمكنك إعادة تفعيل اشتراكك في أي وقت عبر إرسال الأمر:\n` +
          `/start`;
        await sendSingleTelegramMessageWithRetry(botToken, chatId, stopHtml, 'HTML', 1, {
          customReplyMarkup: {
            inline_keyboard: [
              [{ text: '🔔 إعادة تفعيل الإشعارات', callback_data: 'bot_reactivate_notifications' }],
              [{ text: '🌐 زيارة الموقع', url: DEFAULT_SITE_URL }],
            ],
          },
        });
      }
      return subscriberRecord;
    }

    if (rawText.startsWith('/news')) {
      const existingSub = serverTelegramSubs.get(chatId);
      if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
        const newsHtml = buildLatestAnnouncementsHtml(existingSub);
        await sendSingleTelegramMessageWithRetry(botToken, chatId, newsHtml, 'HTML', 1, {
          customReplyMarkup: getBotInteractiveInlineKeyboard(DEFAULT_SITE_URL),
        });
      }
      return existingSub || null;
    }

    if (rawText.startsWith('/help')) {
      const existingSub = serverTelegramSubs.get(chatId);
      const roleStatusText = existingSub?.isVerifiedRole
        ? `مرتبط بحساب موثق (${
            existingSub.role === 'admin'
              ? 'مدير النظام'
              : existingSub.role === 'supervisor'
              ? 'مشرف'
              : 'طالب'
          })`
        : 'مشترك عام (اضغط «ربط حسابي بتيليجرام» في الموقع لتوثيق دورك كطالب أو مشرف)';

      const helpHtml =
        `🩺 <b>مركز المساعدة — بوت تخرج دفعة التمريض 2027</b>\n\n` +
        `<b>الأوامر المتاحة في البوت:</b>\n` +
        `• /start — بدء الاشتراك أو إعادة تفعيل الإشعارات\n` +
        `• /news — عرض آخر الإعلانات المنشورة\n` +
        `• /help — عرض قائمة المساعدة والأزرار التفاعلية\n` +
        `• /stop — إيقاف الإشعارات مؤقتاً\n\n` +
        `🔖 <b>معرف المحادثة (Chat ID):</b> <code>${chatId}</code>\n` +
        `🛡️ <b>حالة حسابك:</b> ${roleStatusText}`;

      if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
        await sendSingleTelegramMessageWithRetry(botToken, chatId, helpHtml, 'HTML', 1, {
          customReplyMarkup: getBotInteractiveInlineKeyboard(DEFAULT_SITE_URL),
        });
      }
      return existingSub || null;
    }

    // For any other text message: do NOT repeat the welcome message on every update.
    // Ensure user exists in database if never seen before, and send a concise navigation prompt.
    let existing = serverTelegramSubs.get(chatId);
    if (!existing) {
      const created = upsertTelegramSubscriberFromBot({
        chatId,
        username: message.from?.username,
        firstName,
        lastName,
        status: 'active',
        markWelcomeSent: true,
      });
      existing = created.subscriber;
      if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
        await sendSingleTelegramMessageWithRetry(
          botToken,
          chatId,
          buildOfficialWelcomeHtml(),
          'HTML',
          1,
          {
            imageUrl: coverImageUrl,
            customReplyMarkup: getBotInteractiveInlineKeyboard(DEFAULT_SITE_URL),
          }
        );
      }
      return existing;
    }

    if (botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
      await sendSingleTelegramMessageWithRetry(
        botToken,
        chatId,
        `🎓 يمكنك استخدام الأزرار التفاعلية أدناه أو إرسال أحد الأوامر:\n/news — آخر الإعلانات\n/help — المساعدة\n/stop — إيقاف الإشعارات`,
        'HTML',
        1,
        {
          customReplyMarkup: getBotInteractiveInlineKeyboard(DEFAULT_SITE_URL),
        }
      );
    }

    return existing;
  }

  // 6.0 Create Single-Use Expiring Deep-Link Token for Website Account Linking («ربط حسابي بتيليجرام»)
  app.post('/api/telegram/create-link-token', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const {
      userId = '',
      fullName = '',
      role = 'student',
      studentId,
      studentNumber,
    } = req.body || {};

    const cleanUserId = String(userId || '').trim();
    const cleanFullName = String(fullName || '').trim() || 'مستخدم المنصة';
    const validRole: 'student' | 'supervisor' | 'admin' =
      role === 'admin' ? 'admin' : role === 'supervisor' ? 'supervisor' : 'student';

    if (!cleanUserId) {
      res.status(400).json({
        ok: false,
        message: 'يرجى تسجيل الدخول في الموقع أولاً لربط حسابك بتيليجرام.',
      });
      return;
    }

    // Resolve botUsername via Telegram getMe if not yet cached
    if (!cachedBotUsername && botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
      try {
        const meRes: any = await fetch(`https://api.telegram.org/bot${botToken}/getMe`).then((r) =>
          r.json()
        );
        if (meRes?.ok && meRes?.result?.username) {
          cachedBotUsername = String(meRes.result.username).trim();
        }
      } catch {
        // ignore
      }
    }

    const randomHex = Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    const token = `LINK_${randomHex}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 60 * 1000); // 30 minutes validity

    const record: ServerTelegramLinkToken = {
      token,
      userId: cleanUserId,
      fullName: cleanFullName,
      role: validRole,
      studentId: studentId ? String(studentId) : undefined,
      studentNumber: studentNumber ? Number(studentNumber) : undefined,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      used: false,
    };

    serverTelegramTokens.set(token, record);
    saveServerTelegramTokens(serverTelegramTokens);

    const botUsernameToUse = cachedBotUsername || 'Nursing2027GradBot';
    const deepLinkUrl = `https://t.me/${botUsernameToUse}?start=${token}`;

    res.json({
      ok: true,
      token,
      botUsername: cachedBotUsername || undefined,
      deepLinkUrl,
      expiresAt: record.expiresAt,
      message: 'تم تجهيز رابط الربط الذكي بحسابك. سيفتح تطبيق Telegram الآن؛ اضغط على Start لإتمام الربط تلقائياً.',
    });
  });

  // 6.0a Create Pending Supervisor Link Invitation by @username («إدارة مشرفي Telegram»)
  app.post('/api/telegram/supervisor-invite', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const {
      username = '',
      fullName = '',
      canViewFinancialDetails = false,
      canEditPayments = false,
      invitedByUid = '',
    } = req.body || {};

    const cleanUsername = String(username || '').replace(/^@/, '').trim();
    if (!cleanUsername || cleanUsername.length < 3) {
      res.status(400).json({
        ok: false,
        message: 'يرجى إدخال معرف مشرف Telegram صالح يبدأ بـ @ (مثال: @ahmed_nurse2027).',
      });
      return;
    }

    if (!cachedBotUsername && botToken && botToken !== 'YOUR_TELEGRAM_BOT_TOKEN') {
      try {
        const meRes: any = await fetch(`https://api.telegram.org/bot${botToken}/getMe`).then((r) =>
          r.json()
        );
        if (meRes?.ok && meRes?.result?.username) {
          cachedBotUsername = String(meRes.result.username).trim();
        }
      } catch {
        // ignore
      }
    }

    const randomHex = Array.from({ length: 16 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
    const token = `SUP_${randomHex}`;
    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days validity for supervisor invite

    const displayName = String(fullName || '').trim() || `المشرف @${cleanUsername}`;
    const record: ServerTelegramLinkToken = {
      token,
      userId: `sup-invite-${cleanUsername.toLowerCase()}`,
      fullName: displayName,
      role: 'supervisor',
      invitedUsername: cleanUsername,
      canViewFinancialDetails: Boolean(canViewFinancialDetails),
      canEditPayments: Boolean(canEditPayments),
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      used: false,
    };

    serverTelegramTokens.set(token, record);
    saveServerTelegramTokens(serverTelegramTokens);

    // Also check if a subscriber with this @username already started the bot earlier!
    let existingMatchedSub: ServerTelegramSubscriber | undefined;
    for (const sub of serverTelegramSubs.values()) {
      if (
        sub.telegramUsername &&
        sub.telegramUsername.toLowerCase() === cleanUsername.toLowerCase() &&
        sub.chatId
      ) {
        existingMatchedSub = sub;
        break;
      }
    }

    const botUsernameToUse = cachedBotUsername || 'Nursing2027GradBot';
    const deepLinkUrl = `https://t.me/${botUsernameToUse}?start=${token}`;

    res.json({
      ok: true,
      token,
      invitedUsername: cleanUsername,
      fullName: displayName,
      canViewFinancialDetails: Boolean(canViewFinancialDetails),
      canEditPayments: Boolean(canEditPayments),
      invitedByUid,
      botUsername: cachedBotUsername || undefined,
      deepLinkUrl,
      expiresAt: record.expiresAt,
      alreadyStartedChatId: existingMatchedSub?.chatId || undefined,
      message: `تم إنشاء دعوة ربط معلقة للمشرف (@${cleanUsername}). بمجرد فتح البوت والضغط على Start عبر رابط الدعوة سيتحول إلى «مشرف مفعّل» برقم Chat ID موثق.`,
    });
  });

  // 6.0c Send Financial Operations Report to Verified Supervisors via Telegram (Strict RBAC & Privacy)
  app.post('/api/telegram/send-financial-report', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const {
      reportMode = 'detailed', // 'detailed' | 'summary_only'
      detailedText = '',
      summaryText = '',
      recipients = [],
      idempotencyKey = '',
    } = req.body || {};

    if (!Array.isArray(recipients) || recipients.length === 0) {
      res.status(400).json({
        ok: false,
        sentCount: 0,
        failedCount: 0,
        results: [],
        message: 'يرجى اختيار مشرف مفعّل واحد على الأقل لإرسال التقرير المالي.',
      });
      return;
    }

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      res.status(503).json({
        ok: false,
        sentCount: 0,
        failedCount: recipients.length,
        results: [],
        message: 'متغير البيئة TELEGRAM_BOT_TOKEN غير مهيأ على الخادم حالياً.',
      });
      return;
    }

    // Deduplicate by idempotencyKey within 5 minutes
    if (idempotencyKey && dispatchedIdempotencyKeys.has(idempotencyKey)) {
      const cached = dispatchedIdempotencyKeys.get(idempotencyKey)!;
      if (Date.now() - cached.timestamp < 5 * 60 * 1000) {
        res.json({
          ok: true,
          deduplicated: true,
          sentCount: cached.sentCount,
          failedCount: cached.failedCount,
          results: [],
          message: 'تم إرسال هذا التقرير المالي مسبقاً ومنع تكرار الإرسال.',
        });
        return;
      }
    }

    let sentCount = 0;
    let failedCount = 0;
    const successfulChatIds: string[] = [];
    const failedChatIds: string[] = [];
    const results: Array<{
      chatId: string;
      fullName: string;
      deliveredMode: 'detailed' | 'summary_only';
      ok: boolean;
      error?: string;
    }> = [];

    for (const rec of recipients) {
      const chatId = String(rec?.chatId || '').trim();
      const fullName = String(rec?.fullName || 'مشرف').trim();
      const role = String(rec?.role || '').trim();
      const isVerifiedSupervisor = Boolean(rec?.isVerifiedSupervisor);
      const canViewFinancialDetails = Boolean(rec?.canViewFinancialDetails);

      // SECURITY GUARD: Never send financial reports to students, public subscribers, or unverified chatIds
      if (
        !chatId ||
        !/^-?\d{5,15}$/.test(chatId) ||
        !isVerifiedSupervisor ||
        (role !== 'supervisor' && role !== 'admin')
      ) {
        failedCount++;
        if (chatId) failedChatIds.push(chatId);
        results.push({
          chatId,
          fullName,
          deliveredMode: 'summary_only',
          ok: false,
          error: 'غير مصرح بإرسال التقارير المالية لغير المشرفين المفعّلين الموثقين.',
        });
        continue;
      }

      // PRIVACY GUARD: Only send detailed student names & amounts if BOTH reportMode === 'detailed' AND supervisor has canViewFinancialDetails === true
      const effectiveMode: 'detailed' | 'summary_only' =
        reportMode === 'detailed' && canViewFinancialDetails
          ? 'detailed'
          : 'summary_only';

      const textToSend =
        effectiveMode === 'detailed'
          ? String(detailedText || summaryText).trim()
          : String(summaryText).trim();

      if (!textToSend) {
        failedCount++;
        failedChatIds.push(chatId);
        continue;
      }

      const sendRes = await sendSingleTelegramMessageWithRetry(
        botToken,
        chatId,
        textToSend,
        'HTML',
        1,
        { linkUrl: `${DEFAULT_SITE_URL}/#admin_dashboard` }
      );

      if (sendRes.ok) {
        sentCount++;
        successfulChatIds.push(chatId);
        results.push({
          chatId,
          fullName,
          deliveredMode: effectiveMode,
          ok: true,
        });
      } else {
        failedCount++;
        failedChatIds.push(chatId);
        results.push({
          chatId,
          fullName,
          deliveredMode: effectiveMode,
          ok: false,
          error: sendRes.errorDescription || 'فشل الإرسال',
        });
      }
    }

    if (idempotencyKey) {
      dispatchedIdempotencyKeys.set(idempotencyKey, {
        sentCount,
        failedCount,
        successfulChatIds,
        failedChatIds,
        blockedChatIds: [],
        timestamp: Date.now(),
      });
    }

    res.json({
      ok: sentCount > 0,
      sentCount,
      failedCount,
      results,
      message:
        sentCount > 0
          ? `تم إرسال التقرير المالي عبر Telegram إلى (${sentCount}) مشرف مفعّل بنجاح.`
          : 'تعذر إرسال التقرير المالي إلى المشرفين المحددين.',
    });
  });

  // 6.0b Sync Published Announcements to Server Cache (for /news and «📢 آخر الإعلانات» button)
  app.post('/api/telegram/sync-announcements', (req, res) => {
    const { announcements = [] } = req.body || {};
    if (Array.isArray(announcements) && announcements.length > 0) {
      const normalized: CachedBotAnnouncement[] = announcements
        .filter((a: any) => a && a.title && (a.status === 'published' || !a.status))
        .map((a: any) => ({
          id: String(a.id || ''),
          title: String(a.title || ''),
          content: String(a.content || a.description || ''),
          publishDate: String(a.publishDate || a.date || ''),
          publishTime: a.publishTime ? String(a.publishTime) : undefined,
          publisherName: a.publisherName || a.author || 'اللجنة التنظيمية',
          audienceType:
            a.audienceType === 'supervisors'
              ? 'supervisors'
              : a.audienceType === 'students'
              ? 'students'
              : 'general',
          linkUrl: a.linkUrl ? String(a.linkUrl) : undefined,
        }));
      if (normalized.length > 0) {
        cachedBotAnnouncements = normalized;
        saveCachedBotAnnouncements(normalized);
      }
    }
    res.json({ ok: true, count: cachedBotAnnouncements.length });
  });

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

      if (meRes.result?.username) {
        cachedBotUsername = String(meRes.result.username).trim();
      }

      // Register Official Bot Commands (/start, /news, /help, /stop) with Telegram
      fetch(`https://api.telegram.org/bot${botToken}/setMyCommands`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commands: [
            { command: 'start', description: 'بدء الاشتراك أو ربط الحساب وتفعيل الإشعارات' },
            { command: 'news', description: 'عرض آخر الإعلانات المنشورة' },
            { command: 'help', description: 'المساعدة وعرض الأزرار التفاعلية' },
            { command: 'stop', description: 'إيقاف الإشعارات مؤقتاً' },
          ],
        }),
      }).catch(() => {});

      // If no webhook is currently active, opportunistically poll getUpdates so /start, /news, /help, /stop & buttons work out-of-the-box!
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

  // 6.1b Fetch & Sync Auto-Registered Telegram Subscribers (/start & /stop & deep-link verified roles)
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

  // 6.3 Send Targeted Telegram Messages (Batched + Photo/Link Support + Per-Announcement Deduplication + Retry-Failed)
  app.post('/api/telegram/send', async (req, res) => {
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const {
      chatIds = [],
      text = '',
      imageUrl = '',
      linkUrl = '',
      parseMode = 'HTML',
      idempotencyKey = '',
      announcementId = '',
      isRetry = false,
    } = req.body || {};

    const rawTargetIds: string[] = Array.isArray(chatIds)
      ? Array.from(new Set(chatIds.map((c: any) => String(c || '').trim()).filter(Boolean)))
      : [];

    // Per-Announcement Per-User Deduplication: never send the same announcement twice to the same user
    const cleanAnnId = String(announcementId || '').trim();
    const alreadyDeliveredSet = cleanAnnId
      ? deliveredAnnouncementChats.get(cleanAnnId) || new Set<string>()
      : new Set<string>();

    const targetIds = cleanAnnId && !isRetry
      ? rawTargetIds.filter((cid) => !alreadyDeliveredSet.has(cid))
      : rawTargetIds;

    if (!botToken || botToken === 'YOUR_TELEGRAM_BOT_TOKEN') {
      res.status(503).json({
        ok: false,
        sentCount: 0,
        failedCount: rawTargetIds.length,
        successfulChatIds: [],
        failedChatIds: rawTargetIds,
        blockedChatIds: [],
        message:
          'متغير البيئة TELEGRAM_BOT_TOKEN غير مهيأ على الخادم بعد. تم حفظ الإعلان وسجل الإرسال مع إمكانية إعادة المحاولة لاحقاً.',
      });
      return;
    }

    const cleanText = String(text || '').trim();
    if (!cleanText || rawTargetIds.length === 0) {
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

    if (targetIds.length === 0 && rawTargetIds.length > 0) {
      res.json({
        ok: true,
        deduplicated: true,
        sentCount: rawTargetIds.length,
        failedCount: 0,
        successfulChatIds: rawTargetIds,
        failedChatIds: [],
        blockedChatIds: [],
        message: 'تم منع إرسال نفس الإعلان مرتين لنفس المشتركين (تم الإرسال لهم مسبقاً).',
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

    const effectiveLinkUrl = String(linkUrl || '').trim() || DEFAULT_SITE_URL;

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
          { imageUrl, linkUrl: effectiveLinkUrl }
        );
        if (result.ok) {
          sentCount++;
          successfulChatIds.push(chatId);
          if (cleanAnnId) {
            alreadyDeliveredSet.add(chatId);
          }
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

    if (cleanAnnId && successfulChatIds.length > 0) {
      deliveredAnnouncementChats.set(cleanAnnId, alreadyDeliveredSet);
      saveDeliveredAnnouncementMap(deliveredAnnouncementChats);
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

  // 6.4 Telegram Bot Webhook Endpoint (/start, /stop, /help, /news, callback_query)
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


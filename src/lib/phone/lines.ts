import type { Lang } from "../engine/i18n";

/** Lines only the phone line needs. The form questions themselves come from the scheme files. */
type Lines = Record<Lang, string>;
const L = <T extends Record<string, Lines>>(x: T) => x;

export const PHONE = L({
  menu: {
    hi: "नमस्ते, सुनो सरकार में आपका स्वागत है। हिंदी के लिए एक दबाइए। For English, press two. தமிழுக்கு மூன்று அழுத்துங்கள்।",
    en: "Namaste, welcome to Suno Sarkar. Hindi ke liye ek dabaiye. For English, press two. For Tamil, press three.",
    ta: "வணக்கம், சுனோ சர்க்கார். தமிழுக்கு மூன்று அழுத்துங்கள்.",
    od: "ନମସ୍କାର, ସୁନୋ ସରକାର।",
  },
  hello: {
    hi: "नमस्ते! मैं सुनो सरकार हूँ। बताइए, आपको किस चीज़ में मदद चाहिए? जैसे लोन, किसान सम्मान निधि, या पेंशन।",
    en: "Namaste! I'm Suno Sarkar. Tell me what you need help with, like a business loan, farmer support, or a pension.",
    ta: "வணக்கம்! நான் சுனோ சர்க்கார். உங்களுக்கு என்ன உதவி வேண்டும்? கடன், விவசாயி உதவி, அல்லது ஓய்வூதியம்?",
    od: "ନମସ୍କାର! ମୁଁ ସୁନୋ ସରକାର। କହନ୍ତୁ, ଆପଣଙ୍କୁ କେଉଁ ସାହାଯ୍ୟ ଦରକାର?",
  },
  docsOffer: {
    hi: "इस फ़ॉर्म के लिए {docs} चाहिए। अगर आप चाहें, तो मैं ये कागज़ सीधे मँगवा सकती हूँ, ताकि आपको कम सवाल सुनने पड़ें। इसके लिए आपके फ़ोन पर एक ओटीपी एसएमएस आएगा। भेज दूँ? हाँ के लिए एक, नहीं के लिए दो।",
    en: "This form needs your {docs}. If you like, I can fetch these papers directly, so you hear fewer questions. You'll get an OTP by SMS for that. Shall I send it? Press one for yes, two for no.",
    ta: "இந்த படிவத்திற்கு {docs} தேவை. விரும்பினால், இவற்றை நான் நேரடியாகப் பெற்றுக்கொள்கிறேன். அதற்கு ஒரு OTP SMS வரும். அனுப்பட்டுமா? ஆம் என்றால் ஒன்று, இல்லை என்றால் இரண்டு.",
    od: "ଏହି ଫର୍ମ ପାଇଁ {docs} ଦରକାର। ମୁଁ ସିଧା ଆଣିପାରିବି। ଏକ OTP SMS ଆସିବ। ପଠାଇବି?",
  },
  otpSent: {
    hi: "ठीक है, ओटीपी भेज दिया है। अब कॉल काट दीजिए, अपना एसएमएस देखिए, और इसी नंबर पर मुझे वापस कॉल कीजिए। आपका फ़ॉर्म जहाँ है वहीं से आगे बढ़ेंगे।",
    en: "Done, I've sent the OTP. Please hang up, check your SMS, and call me back on this same number. We'll continue your form right where we left it.",
    ta: "சரி, OTP அனுப்பிவிட்டேன். அழைப்பைத் துண்டித்து, SMS பார்த்து, இதே எண்ணில் மீண்டும் அழையுங்கள். படிவத்தை அங்கிருந்தே தொடர்வோம்.",
    od: "OTP ପଠାଇଦେଲି। କଲ୍ କାଟି SMS ଦେଖନ୍ତୁ ଏବଂ ଏହି ନମ୍ବରକୁ ପୁଣି କଲ୍ କରନ୍ତୁ।",
  },
  welcomeBackOtp: {
    hi: "नमस्ते, आपका फिर से स्वागत है। आपका {scheme} फ़ॉर्म {done} में से {total} सवाल तक भरा हुआ है। एसएमएस में आया छह अंकों का ओटीपी बोलिए, या फ़ोन पर दबाइए।",
    en: "Welcome back! Your {scheme} form is filled up to {done} of {total} questions. Please say the six-digit OTP from your SMS, or type it on your phone.",
    ta: "மீண்டும் வரவேற்கிறேன்! உங்கள் {scheme} படிவம் {total} இல் {done} கேள்விகள் வரை நிரம்பியுள்ளது. SMS இல் வந்த ஆறு இலக்க OTP ஐச் சொல்லுங்கள் அல்லது அழுத்துங்கள்.",
    od: "ପୁଣି ସ୍ୱାଗତ! ଆପଣଙ୍କ {scheme} ଫର୍ମ {total} ରୁ {done} ପର୍ଯ୍ୟନ୍ତ ପୂରଣ ହୋଇଛି। SMS ର ଛଅ ଅଙ୍କ OTP କହନ୍ତୁ।",
  },
  welcomeBackOtpNew: {
    hi: "नमस्ते, आपका फिर से स्वागत है। आपका {scheme} फ़ॉर्म शुरू हो चुका है। एसएमएस में आया छह अंकों का ओटीपी बोलिए, या फ़ोन पर दबाइए।",
    en: "Welcome back! Your {scheme} form is open and waiting. Please say the six-digit OTP from your SMS, or type it on your phone.",
    ta: "மீண்டும் வரவேற்கிறேன்! உங்கள் {scheme} படிவம் தயாராக உள்ளது. SMS இல் வந்த ஆறு இலக்க OTP ஐச் சொல்லுங்கள் அல்லது அழுத்துங்கள்.",
    od: "ପୁଣି ସ୍ୱାଗତ! ଆପଣଙ୍କ {scheme} ଫର୍ମ ଖୋଲା ଅଛି। SMS ର ଛଅ ଅଙ୍କ OTP କହନ୍ତୁ।",
  },
  otpWrong: {
    hi: "यह ओटीपी मेल नहीं खाया। कृपया एक बार फिर बोलिए या दबाइए।",
    en: "That OTP didn't match. Please say or type it once more.",
    ta: "அந்த OTP பொருந்தவில்லை. மீண்டும் ஒருமுறை சொல்லுங்கள்.",
    od: "OTP ମେଳ ଖାଇଲା ନାହିଁ। ପୁଣି ଥରେ କହନ୍ତୁ।",
  },
  otpExpired: {
    hi: "यह ओटीपी पुराना हो गया है। नया ओटीपी भेज दूँ? नए के लिए एक दबाइए, या बिना कागज़ों के सवालों से फ़ॉर्म भरने के लिए दो।",
    en: "That OTP has expired. Shall I send a new one? Press one for a new OTP, or two to continue with questions instead.",
    ta: "அந்த OTP காலாவதியானது. புதியது அனுப்பட்டுமா? புதியதற்கு ஒன்று, கேள்விகள் மூலம் தொடர இரண்டு.",
    od: "OTP ପୁରୁଣା ହୋଇଗଲା। ନୂଆ ପଠାଇବି? ନୂଆ ପାଇଁ ଏକ, ପ୍ରଶ୍ନ ପାଇଁ ଦୁଇ।",
  },
  otpGiveUp: {
    hi: "कोई बात नहीं, कागज़ बाद में देख लेंगे। अभी सवालों से ही फ़ॉर्म भरते हैं।",
    en: "No problem, we'll skip the papers for now and fill the form by questions.",
    ta: "பரவாயில்லை, இப்போது கேள்விகள் மூலமே படிவத்தை நிரப்புவோம்.",
    od: "ଠିକ ଅଛି, ପ୍ରଶ୍ନ ମାଧ୍ୟମରେ ଫର୍ମ ପୂରଣ କରିବା।",
  },
  docsFetched: {
    hi: "ओटीपी सही है। मैंने आपका {docs} मँगवा लिया है, और इनसे {n} जानकारियाँ भर दी हैं। अब बस कुछ ही सवाल बचे हैं।",
    en: "OTP verified. I've fetched your {docs} and filled {n} details from them. Just a few questions left.",
    ta: "OTP சரி. உங்கள் {docs} பெற்று, {n} விவரங்களை நிரப்பிவிட்டேன். இன்னும் சில கேள்விகளே உள்ளன.",
    od: "OTP ଠିକ। {docs} ଆଣି {n} ତଥ୍ୟ ପୂରଣ କଲି।",
  },
  keypadYesNo: {
    hi: "हाँ के लिए एक, नहीं के लिए दो दबाइए।",
    en: "Press one for yes, two for no.",
    ta: "ஆம் என்றால் ஒன்று, இல்லை என்றால் இரண்டு.",
    od: "ହଁ ପାଇଁ ଏକ, ନା ପାଇଁ ଦୁଇ।",
  },
  keypadDigits: {
    hi: "आप नंबर बोल भी सकते हैं, या फ़ोन पर दबाकर आख़िर में हैश दबाइए।",
    en: "You can say the number, or type it and press hash.",
    ta: "எண்ணைச் சொல்லலாம், அல்லது அழுத்தி ஹேஷ் அழுத்துங்கள்.",
    od: "ନମ୍ବର କହନ୍ତୁ, କିମ୍ବା ଟାଇପ୍ କରି ହ୍ୟାସ୍ ଦବାନ୍ତୁ।",
  },
  smsSent: {
    hi: "मैंने आपको एक एसएमएस भी भेज दिया है, जिसमें आपका नंबर और साथ ले जाने वाले कागज़ों की सूची है।",
    en: "I've also sent you an SMS with your reference number and the list of papers to carry.",
    ta: "உங்கள் குறிப்பு எண் மற்றும் எடுத்துச் செல்ல வேண்டிய ஆவணங்களுடன் ஒரு SMS அனுப்பியுள்ளேன்.",
    od: "ଆପଣଙ୍କୁ ରେଫରେନ୍ସ ନମ୍ବର ସହ SMS ପଠାଇଛି।",
  },
  silence: {
    hi: "मुझे कुछ सुनाई नहीं दिया।",
    en: "I didn't hear anything.",
    ta: "எனக்கு எதுவும் கேட்கவில்லை.",
    od: "କିଛି ଶୁଣିପାରିଲି ନାହିଁ।",
  },
  bye: {
    hi: "कोई बात नहीं, आप कभी भी इसी नंबर पर फिर से कॉल कर सकते हैं। आपका फ़ॉर्म सुरक्षित है। नमस्ते!",
    en: "No problem. You can call this number again any time; your form is saved. Goodbye!",
    ta: "பரவாயில்லை. எப்போது வேண்டுமானாலும் மீண்டும் அழைக்கலாம்; உங்கள் படிவம் சேமிக்கப்பட்டுள்ளது. நன்றி!",
    od: "ଆପଣ ଯେକୌଣସି ସମୟରେ ପୁଣି କଲ୍ କରିପାରିବେ। ଫର୍ମ ସୁରକ୍ଷିତ ଅଛି।",
  },
  goodbyeDone: {
    hi: "धन्यवाद, नमस्ते!",
    en: "Thank you, goodbye!",
    ta: "நன்றி, வணக்கம்!",
    od: "ଧନ୍ୟବାଦ!",
  },
});

export function pl(key: keyof typeof PHONE, lang: Lang, vars: Record<string, string | number> = {}): string {
  return PHONE[key][lang].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

export const SMS = {
  otp: (code: string, lang: Lang) =>
    ({
      hi: `सुनो सरकार: कागज़ मँगवाने की अनुमति के लिए आपका OTP ${code} है। 15 मिनट तक मान्य। किसी को न बताएँ।`,
      en: `Suno Sarkar: your OTP to fetch your documents is ${code}. Valid 15 minutes. Do not share it.`,
      ta: `சுனோ சர்க்கார்: ஆவணங்களைப் பெற OTP ${code}. 15 நிமிடம் செல்லும். யாரிடமும் பகிர வேண்டாம்.`,
      od: `ସୁନୋ ସରକାର: OTP ${code}। 15 ମିନିଟ ବୈଧ।`,
    })[lang],
  confirmation: (v: { scheme: string; tracking: string; appRef: string; docs: string; link: string }, lang: Lang) =>
    ({
      hi: `सुनो सरकार: आपका ${v.scheme} आवेदन तैयार है। ट्रैकिंग: ${v.tracking}। आवेदन संख्या (डेमो): ${v.appRef}। साथ ले जाएँ: ${v.docs}। नज़दीकी CSC या बैंक मित्र को यह SMS दिखाएँ। PDF: ${v.link}`,
      en: `Suno Sarkar: your ${v.scheme} application is ready. Tracking: ${v.tracking}. Application ref (demo): ${v.appRef}. Carry: ${v.docs}. Show this SMS at your nearest CSC or bank mitra. PDF: ${v.link}`,
      ta: `சுனோ சர்க்கார்: உங்கள் ${v.scheme} விண்ணப்பம் தயார். கண்காணிப்பு: ${v.tracking}. விண்ணப்ப எண் (டெமோ): ${v.appRef}. எடுத்துச் செல்லுங்கள்: ${v.docs}. PDF: ${v.link}`,
      od: `ସୁନୋ ସରକାର: ${v.scheme} ଆବେଦନ ପ୍ରସ୍ତୁତ। ଟ୍ରାକିଂ: ${v.tracking}। ଆବେଦନ ନମ୍ବର (ଡେମୋ): ${v.appRef}। ସାଥିରେ ନିଅନ୍ତୁ: ${v.docs}। PDF: ${v.link}`,
    })[lang],
};

/** Twilio <Gather> speech recognition locales */
export const GATHER_LANG: Record<Lang, string> = { hi: "hi-IN", en: "en-IN", ta: "ta-IN", od: "hi-IN" };
/** Twilio <Say> fallback voices when Sarvam TTS is not configured */
export const SAY_LANG: Record<Lang, string> = { hi: "hi-IN", en: "en-IN", ta: "ta-IN", od: "hi-IN" };

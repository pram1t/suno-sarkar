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
    hi: "बढ़िया। इस फ़ॉर्म के लिए मैं आपके डिजिलॉकर से सिर्फ़ ये लूँगी: {docs}। इसके अलावा कुछ नहीं। क्या मैं ये ले लूँ? इसके लिए आपके मोबाइल पर एक ओटीपी आएगा। हाँ के लिए एक, नहीं के लिए दो।",
    en: "Great. For this form I'd take only these from your DigiLocker: {docs}. Nothing else. May I fetch them? You'll get an OTP on your mobile. Press one for yes, two for no.",
    ta: "நல்லது. இந்த படிவத்திற்கு உங்கள் DigiLocker இலிருந்து இவை மட்டும்: {docs}. வேறு எதுவும் இல்லை. எடுக்கலாமா? உங்கள் மொபைலுக்கு OTP வரும். ஆம் என்றால் ஒன்று, இல்லை என்றால் இரண்டு.",
    od: "ଏହି ଫର୍ମ ପାଇଁ DigiLocker ରୁ କେବଳ ଏଗୁଡ଼ିକ: {docs}। ଆଉ କିଛି ନୁହେଁ। ଆଣିବି କି? ଏକ OTP ଆସିବ। ହଁ ପାଇଁ ଏକ, ନା ପାଇଁ ଦୁଇ।",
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
  linkCheck: {
    hi: "एक छोटा सा सवाल: क्या आपका आधार आपके मोबाइल नंबर से जुड़ा है? हाँ के लिए एक, नहीं के लिए दो।",
    en: "One quick question: is your Aadhaar linked to your mobile number? Press one for yes, two for no.",
    ta: "ஒரு சிறிய கேள்வி: உங்கள் ஆதார் உங்கள் மொபைல் எண்ணுடன் இணைக்கப்பட்டுள்ளதா? ஆம் என்றால் ஒன்று, இல்லை என்றால் இரண்டு.",
    od: "ଆପଣଙ୍କ ଆଧାର ମୋବାଇଲ ନମ୍ବର ସହ ଯୋଡ଼ା କି? ହଁ ପାଇଁ ଏକ, ନା ପାଇଁ ଦୁଇ।",
  },
  manualPath: {
    hi: "कोई बात नहीं, हम सवालों से फ़ॉर्म भरते हैं। आख़िर में मैं बता दूँगी कि कौन से कागज़ साथ ले जाने हैं।",
    en: "No problem, we'll fill the form by questions. At the end I'll tell you which papers to take.",
    ta: "பரவாயில்லை, கேள்விகள் மூலம் படிவத்தை நிரப்புவோம். கடைசியில் எந்த ஆவணங்கள் எடுத்துச் செல்ல வேண்டும் என்று சொல்கிறேன்.",
    od: "ଠିକ ଅଛି, ପ୍ରଶ୍ନ ମାଧ୍ୟମରେ ଫର୍ମ ପୂରଣ କରିବା। ଶେଷରେ କେଉଁ କାଗଜ ନେବେ କହିବି।",
  },
  otpSentStay: {
    hi: "ओटीपी भेज दिया है। अगर एसएमएस आ गया है, तो अभी ओटीपी बोलिए या दबाइए। या चाहें तो कॉल काटकर, एसएमएस देखकर, इसी नंबर पर वापस कॉल कीजिए, मुझे आपका फ़ॉर्म याद रहेगा।",
    en: "I've sent the OTP. If you can see the SMS, say or type the OTP now. Or hang up, check your SMS, and call me back on this number. I'll remember your form.",
    ta: "OTP அனுப்பிவிட்டேன். SMS வந்திருந்தால் இப்போதே OTP ஐச் சொல்லுங்கள் அல்லது அழுத்துங்கள். அல்லது அழைப்பைத் துண்டித்து மீண்டும் அழையுங்கள்; உங்கள் படிவம் நினைவில் இருக்கும்.",
    od: "OTP ପଠାଇଦେଲି। SMS ଆସିଥିଲେ ଏବେ OTP କହନ୍ତୁ। ନହେଲେ କଲ୍ କାଟି ପୁଣି କଲ୍ କରନ୍ତୁ, ଫର୍ମ ମନେ ରହିବ।",
  },
  otpCallBack: {
    hi: "ठीक है, जब ओटीपी मिल जाए तो इसी नंबर पर वापस कॉल कीजिए। आपका फ़ॉर्म सुरक्षित है। नमस्ते!",
    en: "Okay, call me back on this number when you have the OTP. Your form is saved. Goodbye!",
    ta: "சரி, OTP கிடைத்ததும் இதே எண்ணில் மீண்டும் அழையுங்கள். உங்கள் படிவம் சேமிக்கப்பட்டுள்ளது. நன்றி!",
    od: "OTP ମିଳିଲେ ଏହି ନମ୍ବରକୁ ପୁଣି କଲ୍ କରନ୍ତୁ। ଫର୍ମ ସୁରକ୍ଷିତ ଅଛି।",
  },
  endFetched: {
    hi: "आपके कागज़ डिजिलॉकर से पहले ही जुड़ गए हैं, इसलिए कुछ साथ ले जाने की ज़रूरत नहीं।",
    en: "Your documents are already attached from DigiLocker, so there's nothing to carry.",
    ta: "உங்கள் ஆவணங்கள் DigiLocker இலிருந்து ஏற்கனவே இணைக்கப்பட்டுள்ளன, எதுவும் எடுத்துச் செல்ல வேண்டாம்.",
    od: "ଆପଣଙ୍କ କାଗଜ DigiLocker ରୁ ଯୋଡ଼ା ହୋଇସାରିଛି, କିଛି ନେବାକୁ ପଡ଼ିବ ନାହିଁ।",
  },
  endEkyc: {
    hi: "बस ई-केवाईसी बाकी है, उसके लिए एक बार नज़दीकी CSC केंद्र पर जाइए।",
    en: "Only eKYC is left; visit your nearest CSC centre once for that.",
    ta: "eKYC மட்டும் மீதமுள்ளது; அதற்கு அருகிலுள்ள CSC மையத்திற்கு ஒருமுறை செல்லுங்கள்.",
    od: "କେବଳ eKYC ବାକି ଅଛି; ନିକଟ CSC କେନ୍ଦ୍ରକୁ ଥରେ ଯାଆନ୍ତୁ।",
  },
  endManual: {
    hi: "इस फ़ॉर्म को जमा करने के लिए अपना {docs} लेकर नज़दीकी CSC केंद्र पर जाइए।",
    en: "To submit this form, take your {docs} to your nearest CSC centre.",
    ta: "இந்த படிவத்தைச் சமர்ப்பிக்க உங்கள் {docs} உடன் அருகிலுள்ள CSC மையத்திற்குச் செல்லுங்கள்.",
    od: "ଏହି ଫର୍ମ ଜମା ପାଇଁ {docs} ନେଇ ନିକଟ CSC କେନ୍ଦ୍ରକୁ ଯାଆନ୍ତୁ।",
  },
  addrCheck: {
    hi: "आधार में आपका पता है: {addr}। क्या आप अभी भी यहीं रहते हैं, और यह पता सही है? हाँ के लिए एक, नहीं के लिए दो।",
    en: "Your address on Aadhaar is: {addr}. Is this still your current address? Press one for yes, two for no.",
    ta: "ஆதாரில் உங்கள் முகவரி: {addr}. இதுவே உங்கள் தற்போதைய முகவரியா? ஆம் என்றால் ஒன்று, இல்லை என்றால் இரண்டு.",
    od: "ଆଧାରରେ ଆପଣଙ୍କ ଠିକଣା: {addr}। ଏହା ଏବେ ବି ଆପଣଙ୍କ ଠିକଣା କି? ହଁ ପାଇଁ ଏକ, ନା ପାଇଁ ଦୁଇ।",
  },
  addrKept: {
    hi: "ठीक है, यही पता रखते हैं।",
    en: "Okay, I'll keep that address.",
    ta: "சரி, அதே முகவரியை வைத்துக்கொள்கிறேன்.",
    od: "ଠିକ ଅଛି, ସେହି ଠିକଣା ରଖୁଛି।",
  },
  addrNew: {
    hi: "ठीक है, अपना अभी का पूरा पता पिन कोड के साथ बताइए: गाँव या मोहल्ला, ज़िला, राज्य और पिन कोड।",
    en: "Okay, please tell me your current full address with the PIN code: village or locality, district, state and PIN.",
    ta: "சரி, உங்கள் தற்போதைய முழு முகவரியை பின் கோடுடன் சொல்லுங்கள்: ஊர், மாவட்டம், மாநிலம், பின் கோடு.",
    od: "ଠିକ ଅଛି, ପିନ କୋଡ ସହ ବର୍ତ୍ତମାନର ପୂରା ଠିକଣା କହନ୍ତୁ।",
  },
  confirmName: {
    hi: "बस पक्का करने के लिए, अपना पूरा नाम बता दीजिए।",
    en: "Just to confirm, could you tell me your full name?",
    ta: "உறுதிப்படுத்த, உங்கள் முழுப் பெயரைச் சொல்லுங்கள்.",
    od: "ନିଶ୍ଚିତ କରିବା ପାଇଁ, ଆପଣଙ୍କ ପୂରା ନାମ କହନ୍ତୁ।",
  },
  resumeShort: {
    hi: "आपका {scheme} का फ़ॉर्म अधूरा है। वहीं से आगे बढ़ें? हाँ के लिए एक, नहीं के लिए दो।",
    en: "Your {scheme} form is half-filled. Shall we continue from where we stopped? Press one for yes, two for no.",
    ta: "உங்கள் {scheme} படிவம் பாதியில் உள்ளது. அங்கிருந்து தொடரலாமா? ஆம் என்றால் ஒன்று, இல்லை என்றால் இரண்டு.",
    od: "ଆପଣଙ୍କ {scheme} ଫର୍ମ ଅଧା ଅଛି। ସେଠାରୁ ଆଗକୁ ବଢ଼ିବା? ହଁ ପାଇଁ ଏକ, ନା ପାଇଁ ଦୁଇ।",
  },
  welcomeDone: {
    hi: "नमस्ते! आपका {scheme} का आवेदन पूरा हो चुका है, ट्रैकिंग नंबर {tracking}। आज मैं आपकी क्या मदद करूँ?",
    en: "Namaste! Your {scheme} application is complete, tracking number {tracking}. How can I help you today?",
    ta: "வணக்கம்! உங்கள் {scheme} விண்ணப்பம் முடிந்துவிட்டது, கண்காணிப்பு எண் {tracking}. இன்று எப்படி உதவலாம்?",
    od: "ନମସ୍କାର! ଆପଣଙ୍କ {scheme} ଆବେଦନ ସମ୍ପୂର୍ଣ୍ଣ, ଟ୍ରାକିଂ ନମ୍ବର {tracking}। ଆଜି କିପରି ସାହାଯ୍ୟ କରିବି?",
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
    hi: "ओटीपी सही है। मैंने डिजिलॉकर से आपका {docs} ले लिया है, और इनसे {n} जानकारियाँ भर दी हैं। आपका पता अभी भी वही है या नहीं, यह मैं आपसे पूछ लूँगी।",
    en: "OTP verified. I've fetched your {docs} from DigiLocker and filled {n} details. I'll also check that your address is still current.",
    ta: "OTP சரி. DigiLocker இலிருந்து உங்கள் {docs} பெற்று {n} விவரங்களை நிரப்பினேன். உங்கள் முகவரி இன்னும் அதுவே தானா என்று கேட்கிறேன்.",
    od: "OTP ଠିକ। DigiLocker ରୁ {docs} ଆଣି {n} ତଥ୍ୟ ପୂରଣ କଲି। ଠିକଣା ଏବେ ବି ସେଇଆ କି ପଚାରିବି।",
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

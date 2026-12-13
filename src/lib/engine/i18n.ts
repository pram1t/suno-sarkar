export type Lang = "en" | "hi" | "ta" | "od";
export const LANGS: Lang[] = ["en", "hi", "ta", "od"];

/** BCP-47 codes used by Sarvam and the browser speech APIs. */
export const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", od: "od-IN" };
/** Browser Web Speech uses "or-IN" for Odia. */
export const BROWSER_LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN", ta: "ta-IN", od: "or-IN" };

export type L10n = Record<Lang, string>;

/** Every line the agent can say. Bhojpuri speakers get Hindi (mutually intelligible, and what TTS speaks best). */
const PHRASES = {
  greet: {
    en: "Namaste! Let's fill the {scheme} form. I'll ask you a few simple questions, one at a time.",
    hi: "नमस्ते! {scheme} का फ़ॉर्म भरते हैं। मैं एक-एक करके कुछ आसान सवाल पूछूँगी।",
    ta: "வணக்கம்! {scheme} படிவத்தை நிரப்புவோம். ஒவ்வொன்றாக சில எளிய கேள்விகள் கேட்கிறேன்.",
    od: "ନମସ୍କାର! {scheme} ଫର୍ମ ଭରିବା। ମୁଁ ଗୋଟିଏ ଗୋଟିଏ କରି କିଛି ସହଜ ପ୍ରଶ୍ନ ପଚାରିବି।",
  },
  reuse: {
    en: "I've taken some details from your last form: {fields}. I won't ask for them again.",
    hi: "आपकी कुछ जानकारी पिछले फ़ॉर्म से ले ली है — {fields}। वह दोबारा नहीं पूछूँगी।",
    ta: "சில தகவல்களை முந்தைய படிவத்திலிருந்து எடுத்துக்கொண்டேன் — {fields}. அவற்றை மீண்டும் கேட்கமாட்டேன்.",
    od: "କିଛି ତଥ୍ୟ ଆଗ ଫର୍ମରୁ ନେଇଛି — {fields}। ତାହା ପୁଣି ପଚାରିବି ନାହିଁ।",
  },
  askScheme: {
    en: "Tell me, how can I help you? You can ask about any scheme, or we can fill a form together.",
    hi: "बताइए, मैं आपकी क्या मदद करूँ? किसी भी योजना के बारे में पूछ सकते हैं, या साथ में फ़ॉर्म भी भर सकते हैं।",
    ta: "சொல்லுங்கள், நான் எப்படி உதவலாம்? எந்தத் திட்டம் பற்றியும் கேட்கலாம், அல்லது சேர்ந்து படிவம் நிரப்பலாம்.",
    od: "କୁହନ୍ତୁ, ମୁଁ କିପରି ସାହାଯ୍ୟ କରିବି? ଯେକୌଣସି ଯୋଜନା ବିଷୟରେ ପଚାରିପାରିବେ, କିମ୍ବା ଏକାଠି ଫର୍ମ ଭରିପାରିବା।",
  },
  clarify: {
    en: "Do you need a loan for your business, money for farming, or a widow pension?",
    hi: "आपको दुकान-धंधे के लिए लोन चाहिए, खेती का किसान पैसा, या विधवा पेंशन?",
    ta: "உங்களுக்கு தொழிலுக்குக் கடனா, விவசாய உதவித் தொகையா, அல்லது விதவை ஓய்வூதியமா?",
    od: "ଆପଣଙ୍କୁ ବ୍ୟବସାୟ ପାଇଁ ଋଣ, ଚାଷୀ ସହାୟତା, ନା ବିଧବା ଭତ୍ତା ଦରକାର?",
  },
  unknownScheme: {
    en: "Sorry, that scheme isn't on my list yet. I can help with the MUDRA loan, PM-KISAN and the widow pension, or connect you to a helper.",
    hi: "माफ़ कीजिए, यह योजना अभी मेरी सूची में नहीं है। मैं मुद्रा लोन, पीएम-किसान और विधवा पेंशन भरवा सकती हूँ, या किसी मददगार से जोड़ सकती हूँ।",
    ta: "மன்னிக்கவும், இந்தத் திட்டம் இன்னும் என் பட்டியலில் இல்லை. முத்ரா கடன், பிஎம்-கிசான், விதவை ஓய்வூதியம் நிரப்ப உதவ முடியும், அல்லது ஒரு உதவியாளரிடம் இணைக்க முடியும்.",
    od: "କ୍ଷମା କରିବେ, ଏହି ଯୋଜନା ଏବେ ମୋ ତାଲିକାରେ ନାହିଁ। ମୁଁ ମୁଦ୍ରା ଋଣ, ପିଏମ-କିସାନ ଓ ବିଧବା ଭତ୍ତା ଭରାଇ ପାରିବି, କିମ୍ବା ଜଣେ ସହାୟକଙ୍କ ସହ ଯୋଡ଼ି ପାରିବି।",
  },
  confirm: {
    en: "{label}: {value}. Is that right?",
    hi: "{label} {value} — सही है?",
    ta: "{label} {value} — சரியா?",
    od: "{label} {value} — ଠିକ୍ ତ?",
  },
  lowConf: {
    en: "Did you say {value}? Yes or no?",
    hi: "क्या आपने कहा {value}? हाँ या नहीं?",
    ta: "நீங்கள் {value} என்று சொன்னீர்களா? ஆம் அல்லது இல்லை?",
    od: "ଆପଣ {value} କହିଲେ କି? ହଁ ନା ନାହିଁ?",
  },
  yesNoOnly: {
    en: "Please just say yes or no.",
    hi: "बस हाँ या नहीं बोलिए।",
    ta: "ஆம் அல்லது இல்லை என்று மட்டும் சொல்லுங்கள்.",
    od: "କେବଳ ହଁ ବା ନାହିଁ କୁହନ୍ତୁ।",
  },
  reask: {
    en: "No problem, please tell me again.",
    hi: "कोई बात नहीं, फिर से बताइए।",
    ta: "பரவாயில்லை, மீண்டும் சொல்லுங்கள்.",
    od: "କିଛି ଅସୁବିଧା ନାହିଁ, ପୁଣି କୁହନ୍ତୁ।",
  },
  notUnderstood: {
    en: "Sorry, I didn't quite catch that.",
    hi: "माफ़ कीजिए, ठीक से समझ नहीं आया।",
    ta: "மன்னிக்கவும், சரியாகப் புரியவில்லை.",
    od: "କ୍ଷମା କରିବେ, ଠିକ୍ ବୁଝିପାରିଲି ନାହିଁ।",
  },
  digitsHint: {
    en: "I got {n} digits. Please say the whole number again, one digit at a time.",
    hi: "मुझे {n} अंक मिले। कृपया पूरा नंबर एक-एक अंक करके फिर से बोलिए।",
    ta: "எனக்கு {n} இலக்கங்கள் கிடைத்தன. முழு எண்ணையும் ஒவ்வொரு இலக்கமாக மீண்டும் சொல்லுங்கள்.",
    od: "ମୁଁ {n}ଟି ଅଙ୍କ ପାଇଲି। ପୂରା ନମ୍ବର ଗୋଟିଏ ଗୋଟିଏ ଅଙ୍କ କରି ପୁଣି କୁହନ୍ତୁ।",
  },
  noisy: {
    en: "It's a bit noisy. Please hold the phone closer and speak.",
    hi: "थोड़ा शोर है, फ़ोन पास रखकर बोलिए।",
    ta: "கொஞ்சம் சத்தமாக இருக்கிறது, போனை அருகில் வைத்துப் பேசுங்கள்.",
    od: "ଟିକେ ଗହଳି ଅଛି, ଫୋନ ପାଖରେ ରଖି କୁହନ୍ତୁ।",
  },
  goBack: {
    en: "Okay, tell me {label} again.",
    hi: "ठीक है, {label} फिर से बताइए।",
    ta: "சரி, {label} மீண்டும் சொல்லுங்கள்.",
    od: "ଠିକ୍ ଅଛି, {label} ପୁଣି କୁହନ୍ତୁ।",
  },
  handoff: {
    en: "Looks like we're stuck here. Don't worry, your form is saved, and a helper can fill this one in over WhatsApp. Let's move on.",
    hi: "लगता है यहाँ थोड़ी दिक्कत हो रही है। चिंता मत कीजिए — आपका फ़ॉर्म सेव है, और यह सवाल कोई मददगार WhatsApp से भर देगा। हम आगे बढ़ते हैं।",
    ta: "இங்கே கொஞ்சம் சிரமம் இருக்கிறது. கவலைப்பட வேண்டாம் — உங்கள் படிவம் சேமிக்கப்பட்டது, இந்தக் கேள்வியை ஒரு உதவியாளர் வாட்ஸ்அப் மூலம் நிரப்புவார். நாம் தொடர்வோம்.",
    od: "ଏଠି ଟିକେ ଅସୁବିଧା ହେଉଛି। ଚିନ୍ତା କରନ୍ତୁ ନାହିଁ — ଆପଣଙ୍କ ଫର୍ମ ସେଭ୍ ଅଛି, ଏହି ପ୍ରଶ୍ନ ଜଣେ ସହାୟକ ହ୍ୱାଟସଆପରେ ଭରିଦେବେ। ଆମେ ଆଗକୁ ବଢ଼ିବା।",
  },
  eligible: {
    en: "Good news! As per the rules, you are eligible for {scheme}.",
    hi: "अच्छी ख़बर! नियमों के हिसाब से आप {scheme} के लिए योग्य हैं।",
    ta: "நல்ல செய்தி! விதிகளின்படி நீங்கள் {scheme} பெறத் தகுதியானவர்.",
    od: "ଭଲ ଖବର! ନିୟମ ଅନୁସାରେ ଆପଣ {scheme} ପାଇଁ ଯୋଗ୍ୟ।",
  },
  ineligible: {
    en: "I'll be honest with you: you are not eligible for {scheme}, because {reason}.",
    hi: "मैं आपको सच बताऊँगी — आप {scheme} के लिए योग्य नहीं हैं, क्योंकि {reason}।",
    ta: "உண்மையைச் சொல்கிறேன் — நீங்கள் {scheme} பெறத் தகுதியில்லை, ஏனெனில் {reason}.",
    od: "ମୁଁ ସତ କହିବି — ଆପଣ {scheme} ପାଇଁ ଯୋଗ୍ୟ ନୁହଁନ୍ତି, କାରଣ {reason}।",
  },
  suggest: {
    en: "But you can apply for {other}. Shall we fill that form now?",
    hi: "लेकिन आप {other} के लिए आवेदन कर सकते हैं। क्या अभी उसका फ़ॉर्म भरें?",
    ta: "ஆனால் நீங்கள் {other} க்கு விண்ணப்பிக்கலாம். இப்போது அந்தப் படிவத்தை நிரப்பலாமா?",
    od: "କିନ୍ତୁ ଆପଣ {other} ପାଇଁ ଆବେଦନ କରିପାରିବେ। ଏବେ ସେହି ଫର୍ମ ଭରିବା କି?",
  },
  noSuggest: {
    en: "No other scheme matches your details right now. You can get help at your nearest CSC centre.",
    hi: "अभी कोई और योजना आपकी जानकारी से मेल नहीं खाती। नज़दीकी CSC केंद्र पर मदद मिल सकती है।",
    ta: "இப்போது வேறு எந்தத் திட்டமும் பொருந்தவில்லை. அருகிலுள்ள இ-சேவை மையத்தில் உதவி கிடைக்கும்.",
    od: "ଏବେ ଆଉ କୌଣସି ଯୋଜନା ମେଳ ଖାଉନାହିଁ। ନିକଟସ୍ଥ CSC କେନ୍ଦ୍ରରେ ସାହାଯ୍ୟ ମିଳିପାରିବ।",
  },
  criteriaAsk: {
    en: "Does this fit you? Shall we start the form?",
    hi: "क्या आप इन शर्तों में आते हैं? फ़ॉर्म शुरू करें?",
    ta: "இந்த நிபந்தனைகள் உங்களுக்குப் பொருந்துமா? படிவத்தைத் தொடங்கலாமா?",
    od: "ଏହି ସର୍ତ୍ତ ଆପଣଙ୍କ ପାଇଁ ଠିକ କି? ଫର୍ମ ଆରମ୍ଭ କରିବା?",
  },
  criteriaNo: {
    en: "Thank you for telling me now, it saves you a wasted application.",
    hi: "अभी बता दिया, अच्छा किया। इससे बेकार का आवेदन बच गया।",
    ta: "இப்போதே சொன்னதற்கு நன்றி, வீண் விண்ணப்பம் தவிர்க்கப்பட்டது.",
    od: "ଏବେ କହିଲେ, ଭଲ କଲେ। ବୃଥା ଆବେଦନ ବଞ୍ଚିଗଲା।",
  },
  amountYearly: {
    en: "So in a full year, that's about {value}.",
    hi: "यानी पूरे साल में करीब {value}।",
    ta: "அதாவது ஒரு முழு ஆண்டில் சுமார் {value}.",
    od: "ଅର୍ଥାତ୍ ପୂରା ବର୍ଷରେ ପ୍ରାୟ {value}।",
  },
  amountUpper: {
    en: "I'll note the higher figure.",
    hi: "मैं ऊपर वाली रकम लिख रही हूँ।",
    ta: "அதிகமான தொகையைக் குறிக்கிறேன்.",
    od: "ମୁଁ ଅଧିକ ରାଶି ଲେଖୁଛି।",
  },
  suggestConfirm: {
    en: "On your Aadhaar, {label}: {value}. Is this still correct and current?",
    hi: "आधार में {label}: {value}। क्या यह अभी भी सही है?",
    ta: "ஆதாரில் உங்கள் {label}: {value}. இது இன்னும் சரியானதா?",
    od: "ଆଧାରରେ ଆପଣଙ୍କ {label}: {value}। ଏହା ଏବେ ବି ଠିକ କି?",
  },
  updated: {
    en: "Updated. {label}: {value}.",
    hi: "बदल दिया। {label}: {value}।",
    ta: "மாற்றிவிட்டேன். {label}: {value}.",
    od: "ବଦଳାଇଦେଲି। {label}: {value}।",
  },
  readbackAskShort: {
    en: "Anything else to change? If everything is correct, say yes.",
    hi: "और कुछ बदलना है? सब सही हो तो हाँ बोलिए।",
    ta: "வேறு ஏதாவது மாற்ற வேண்டுமா? எல்லாம் சரி என்றால் ஆம் என்று சொல்லுங்கள்.",
    od: "ଆଉ କିଛି ବଦଳାଇବେ? ସବୁ ଠିକ ହେଲେ ହଁ କୁହନ୍ତୁ।",
  },
  helpElse: {
    en: "Is there anything else I can help you with?",
    hi: "क्या मैं किसी और चीज़ में आपकी मदद कर सकती हूँ?",
    ta: "வேறு ஏதாவது உதவி வேண்டுமா?",
    od: "ଆଉ କିଛିରେ ମୁଁ ସାହାଯ୍ୟ କରିପାରିବି କି?",
  },
  readbackIntro: {
    en: "Now I'll read the whole form back to you.",
    hi: "अब मैं पूरा फ़ॉर्म पढ़कर सुनाती हूँ।",
    ta: "இப்போது முழுப் படிவத்தையும் படித்துக் காட்டுகிறேன்.",
    od: "ଏବେ ମୁଁ ପୂରା ଫର୍ମ ପଢ଼ି ଶୁଣାଉଛି।",
  },
  readbackItem: { en: "{label}: {value}", hi: "{label}: {value}", ta: "{label}: {value}", od: "{label}: {value}" },
  readbackChanged: {
    en: "Note, this was changed. {label}: {value}",
    hi: "ध्यान दीजिए, यह बदला गया था — {label}: {value}",
    ta: "கவனியுங்கள், இது மாற்றப்பட்டது — {label}: {value}",
    od: "ଧ୍ୟାନ ଦିଅନ୍ତୁ, ଏହା ବଦଳାଯାଇଥିଲା — {label}: {value}",
  },
  readbackPending: {
    en: "{label}: still pending, a helper will fill it in",
    hi: "{label}: अभी बाकी है, मददगार भरेंगे",
    ta: "{label}: இன்னும் நிரப்பப்படவில்லை, உதவியாளர் நிரப்புவார்",
    od: "{label}: ଏବେ ବାକି ଅଛି, ସହାୟକ ଭରିବେ",
  },
  readbackAsk: {
    en: "Is everything correct? Say yes, or say the name of what you want to change.",
    hi: "क्या सब सही है? हाँ बोलिए — या जो बदलना है, उसका नाम बोलिए।",
    ta: "எல்லாம் சரியா? ஆம் என்று சொல்லுங்கள் — அல்லது மாற்ற வேண்டியதின் பெயரைச் சொல்லுங்கள்.",
    od: "ସବୁ ଠିକ୍ ଅଛି କି? ହଁ କୁହନ୍ତୁ — କିମ୍ବା ଯାହା ବଦଳାଇବାକୁ ଅଛି ତାର ନାମ କୁହନ୍ତୁ।",
  },
  whichField: {
    en: "What would you like to change? For example: name, age, or loan amount.",
    hi: "कौन सी जानकारी बदलनी है? जैसे — नाम, उम्र, या लोन की रकम।",
    ta: "எந்தத் தகவலை மாற்ற வேண்டும்? உதாரணமாக — பெயர், வயது, அல்லது கடன் தொகை.",
    od: "କେଉଁ ତଥ୍ୟ ବଦଳାଇବାକୁ ଅଛି? ଯେପରି — ନାମ, ବୟସ, ବା ଋଣ ପରିମାଣ।",
  },
  done: {
    en: "Your form is ready! Your tracking number is {tracking}. You can send it on WhatsApp to your family or a bank mitra. You'll need to sign or put your thumbprint yourself.",
    hi: "आपका फ़ॉर्म तैयार है! ट्रैकिंग नंबर है {tracking}। आप इसे WhatsApp पर परिवार या बैंक मित्र को भेज सकते हैं। दस्तख़त या अँगूठा आपको ख़ुद लगाना होगा।",
    ta: "உங்கள் படிவம் தயார்! கண்காணிப்பு எண் {tracking}. இதை வாட்ஸ்அப்பில் குடும்பத்தினருக்கோ வங்கி உதவியாளருக்கோ அனுப்பலாம். கையெழுத்து நீங்களே போட வேண்டும்.",
    od: "ଆପଣଙ୍କ ଫର୍ମ ପ୍ରସ୍ତୁତ! ଟ୍ରାକିଂ ନମ୍ବର {tracking}। ଏହାକୁ ହ୍ୱାଟସଆପରେ ପରିବାର ବା ବ୍ୟାଙ୍କ ମିତ୍ରଙ୍କୁ ପଠାଇ ପାରିବେ। ଦସ୍ତଖତ ଆପଣଙ୍କୁ ନିଜେ କରିବାକୁ ହେବ।",
  },
  another: {
    en: "Do you want to fill another form?",
    hi: "कोई और फ़ॉर्म भरना है?",
    ta: "வேறு ஏதாவது படிவம் நிரப்ப வேண்டுமா?",
    od: "ଆଉ କିଛି ଫର୍ମ ଭରିବାକୁ ଅଛି କି?",
  },
  bye: {
    en: "Thank you! You spoke, and the government listened.",
    hi: "धन्यवाद! आपने बोला, सरकार ने सुना।",
    ta: "நன்றி! நீங்கள் பேசினீர்கள், அரசு கேட்டது.",
    od: "ଧନ୍ୟବାଦ! ଆପଣ କହିଲେ, ସରକାର ଶୁଣିଲା।",
  },
  resume: {
    en: "Last time your {scheme} form was half done. Shall we continue?",
    hi: "पिछली बार आपका {scheme} का फ़ॉर्म आधा बचा था — आगे चलें?",
    ta: "கடந்த முறை உங்கள் {scheme} படிவம் பாதியில் நின்றது — தொடரலாமா?",
    od: "ଗତ ଥର ଆପଣଙ୍କ {scheme} ଫର୍ମ ଅଧା ରହିଯାଇଥିଲା — ଆଗକୁ ବଢ଼ିବା କି?",
  },
  freshStart: {
    en: "Okay, let's start fresh.",
    hi: "ठीक है, नई शुरुआत करते हैं।",
    ta: "சரி, புதிதாகத் தொடங்குவோம்.",
    od: "ଠିକ୍ ଅଛି, ନୂଆ କରି ଆରମ୍ଭ କରିବା।",
  },
  notOnList: {
    en: "That one isn't something I can fill here yet, but let me tell you what I know.",
    hi: "यह योजना अभी मैं यहाँ नहीं भरवा सकती, पर जो जानती हूँ वह बताती हूँ।",
    ta: "இந்தத் திட்டத்தை இங்கே இன்னும் நிரப்ப முடியாது, ஆனால் எனக்குத் தெரிந்ததைச் சொல்கிறேன்.",
    od: "ଏହି ଯୋଜନା ଏବେ ମୁଁ ଏଠି ଭରାଇ ପାରିବି ନାହିଁ, କିନ୍ତୁ ଯାହା ଜାଣେ କହୁଛି।",
  },
  consultOffer: {
    en: "{scheme} could help you here. {summary} Shall we fill its form now?",
    hi: "{scheme} आपके काम आ सकती है। {summary} क्या अभी इसका फ़ॉर्म भरें?",
    ta: "{scheme} உங்களுக்கு உதவலாம். {summary} இப்போது அதன் படிவத்தை நிரப்பலாமா?",
    od: "{scheme} ଆପଣଙ୍କ କାମରେ ଆସିପାରେ। {summary} ଏବେ ଏହାର ଫର୍ମ ଭରିବା କି?",
  },
  consultAsk: {
    en: "Shall we fill the {scheme} form now?",
    hi: "क्या अभी {scheme} का फ़ॉर्म भरें?",
    ta: "இப்போது {scheme} படிவத்தை நிரப்பலாமா?",
    od: "ଏବେ {scheme} ଫର୍ମ ଭରିବା କି?",
  },
  consultNo: {
    en: "No problem. Tell me anything else you need help with.",
    hi: "कोई बात नहीं। और किसी चीज़ में मदद चाहिए तो बोलिए।",
    ta: "பரவாயில்லை. வேறு ஏதாவது உதவி வேண்டுமென்றால் சொல்லுங்கள்.",
    od: "କିଛି ଅସୁବିଧା ନାହିଁ। ଆଉ କିଛି ସାହାଯ୍ୟ ଦରକାର ହେଲେ କୁହନ୍ତୁ।",
  },
  yes: { en: "Yes", hi: "हाँ", ta: "ஆம்", od: "ହଁ" },
  no: { en: "No", hi: "नहीं", ta: "இல்லை", od: "ନାହିଁ" },
  rupees: { en: "rupees", hi: "रुपये", ta: "ரூபாய்", od: "ଟଙ୍କା" },
  crore: { en: "crore", hi: "करोड़", ta: "கோடி", od: "କୋଟି" },
  lakh: { en: "lakh", hi: "लाख", ta: "லட்சம்", od: "ଲକ୍ଷ" },
  thousand: { en: "thousand", hi: "हज़ार", ta: "ஆயிரம்", od: "ହଜାର" },
  hundred: { en: "hundred", hi: "सौ", ta: "நூறு", od: "ଶହ" },
  and: { en: "and", hi: "और", ta: "மற்றும்", od: "ଓ" },
} satisfies Record<string, L10n>;

export type PhraseKey = keyof typeof PHRASES;

export function t(key: PhraseKey, lang: Lang, vars: Record<string, string | number> = {}): string {
  const tpl = PHRASES[key][lang] ?? PHRASES[key].en;
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

export function pick(l: Partial<L10n> | null | undefined, lang: Lang): string {
  if (!l) return "";
  return l[lang] ?? l.en ?? l.hi ?? Object.values(l)[0] ?? "";
}

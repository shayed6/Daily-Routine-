import React from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Database,
  Globe,
  HardDrive,
  Languages,
  Mail,
  MapPin,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { Language } from '../../types/app';

interface PrivacyPolicyScreenProps {
  lang: Language;
  onToggleLanguage: () => void;
  onBack: () => void;
}

export function PrivacyPolicyScreen({
  lang,
  onToggleLanguage,
  onBack,
}: PrivacyPolicyScreenProps) {
  const isBn = lang === 'bn';

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#172B4D]">
      <header className="sticky top-0 z-20 h-14 bg-[#F5F8FC]/92 backdrop-blur-md border-b border-[#E6EDF5]">
        <div className="max-w-3xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] px-2 -ml-2 rounded-xl hover:bg-white text-[#123B70] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={2.2} />
            <span>{isBn ? 'অ্যাপে ফিরুন' : 'Back to App'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="min-h-[38px] px-3 rounded-xl bg-white border border-[#E6EDF5] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Languages className="w-4 h-4" strokeWidth={2} />
            <span>{isBn ? 'English' : 'বাংলা'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Hero */}
        <section className="surface-card rounded-3xl p-6 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E9F8F1] text-[#18A66A] text-xs font-bold">
            <ShieldCheck className="w-4 h-4" strokeWidth={2.2} />
            <span>{isBn ? 'প্রাইভেসি পলিসি' : 'Privacy Policy'}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#123B70]">
            {isBn
              ? 'My Day — গোপনীয়তা নীতি'
              : 'My Day — Privacy Policy'}
          </h1>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'এই গোপনীয়তা নীতি স্পষ্টভাবে ব্যাখ্যা করে My Day অ্যাপটি আপনার ডিভাইসে কী ডেটা সংরক্ষণ করে, কখন লোকেশন ব্যবহার করে এবং কোন থার্ড-পার্টি সেবাগুলো প্রযুক্তিগত তথ্য গ্রহণ করে।'
              : 'This Privacy Policy explains what data My Day stores on your device, when location access is used, and which third-party services receive technical request data.'}
          </p>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#718096] pt-1">
            <CalendarDays className="w-4 h-4 text-[#2468C9]" strokeWidth={2} />
            <span>
              {isBn
                ? 'কার্যকর তারিখ: ১ জানুয়ারি ২০২৭'
                : 'Effective Date: January 1, 2027'}
            </span>
          </div>
        </section>

        {/* 1. Local Storage & Optional Account */}
        <section className="surface-card rounded-2xl p-5 space-y-2.5">
          <h2 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
            <HardDrive className="w-4.5 h-4.5 text-[#18A66A]" strokeWidth={2.1} />
            <span>
              {isBn
                ? '১. লোকাল ডেটা ও ঐচ্ছিক ক্লাউড অ্যাকাউন্ট'
                : '1. Local Data & Optional Cloud Account'}
            </span>
          </h2>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'My Day লগইন ছাড়াই সম্পূর্ণ ব্যবহার করা যায়। আপনার টাস্ক, রুটিন, চেক-ইন, পানি গ্রহণ ও রিমাইন্ডার, খরচ, ব্যায়াম, GPS রুট ও নোট সবসময় শুধু আপনার ডিভাইসের localStorage-এ সংরক্ষিত থাকে — এগুলো কখনো ক্লাউডে পাঠানো হয় না।'
              : 'My Day works fully without signing in. Your tasks, routines, check-ins, water intake and reminders, expenses, workouts, GPS routes, and notes always stay exclusively on your device via localStorage and are never uploaded to the cloud.'}
          </p>
          <ul className="list-disc pl-5 text-sm text-[#4A5568] space-y-1.5 pt-1">
            <li>
              {isBn
                ? 'গেস্ট মোড: লগইন না করলে আপনার XP, লেভেল এবং সব ডেটা শুধু এই ডিভাইসেই থাকে। লগইন করার পর গেস্ট XP ক্লাউডে যোগ করা হয় না।'
                : 'Guest mode: without signing in, your XP, level, and all records stay strictly on this device. Guest XP is never merged into a cloud account on login.'}
            </li>
            <li>
              {isBn
                ? 'ঐচ্ছিক অ্যাকাউন্ট ও লিডারবোর্ড: আপনি Google অথবা ইমেইল/পাসওয়ার্ড দিয়ে অ্যাকাউন্ট তৈরি করলে শুধু আপনার প্রদর্শনী নাম (display name) এবং মোট XP (পূর্ণসংখ্যার শতভাগ এককে) Cloud Firestore-এ সংরক্ষিত হয়, সাথে দৈনিক সীমা যাচাইয়ের জন্য action-টাইপ ও তারিখ (Asia/Dhaka) ভিত্তিক XP রেকর্ড থাকে।'
                : 'Optional account & leaderboard: if you sign in with Google or email/password, only your display name and total XP (stored as integer hundredths) are saved in Cloud Firestore, along with per-day action counters and immutable XP event records (Asia/Dhaka date) to enforce daily limits.'}
            </li>
            <li>
              {isBn
                ? 'লিডারবোর্ডে দৃশ্যমানতা: শুধুমাত্র লগইন করা ব্যবহারকারীরা শীর্ষ ৫০ লিডারবোর্ড দেখতে পারেন। সেখানে কেবল নাম ও XP দেখানো হয় — কখনোই আপনার ইমেইল ঠিকানা প্রকাশিত হয় না।'
                : 'Leaderboard visibility: only signed-in users can view the Top 50 Leaderboard. Only display names and total XP are shown — email addresses are never exposed.'}
            </li>
            <li>
              {isBn
                ? 'স্টোরেজ কী (localStorage): daily_routine_app_state_v2 (অ্যাপের লোকাল ডেটা) এবং daily_routine_demo_cleaned_v1 (এককালীন ক্লিনআপ ফ্ল্যাগ)।'
                : 'Storage keys (localStorage): daily_routine_app_state_v2 (local app state) and daily_routine_demo_cleaned_v1 (one-time cleanup flag).'}
            </li>
            <li>
              {isBn
                ? 'ক্যালেন্ডার (.ics) এক্সপোর্ট: প্ল্যানার থেকে ডাউনলোড করা .ics ফাইলটি সম্পূর্ণ আপনার ব্রাউজারেই তৈরি হয়; কোনো সার্ভারে যায় না।'
                : 'Calendar (.ics) export: files exported from the Planner are generated locally in your browser and never sent to a server.'}
            </li>
          </ul>
        </section>

        {/* 2. Location Data */}
        <section className="surface-card rounded-2xl p-5 space-y-2.5">
          <h2 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
            <MapPin className="w-4.5 h-4.5 text-[#2468C9]" strokeWidth={2.1} />
            <span>
              {isBn
                ? '২. লোকেশন (GPS) শুধু ব্যায়ামের সময় ব্যবহার হয়'
                : '2. Location Is Used Only During a Workout'}
            </span>
          </h2>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'আপনি যখন Exercise পেজ থেকে Walking, Running বা Cycling সেশনে "শুরু করুন" বোতামে চাপেন, কেবল তখনই ব্রাউজার আপনার লোকেশন অনুমতি চায়।'
              : 'Location permission is requested only when you tap Start for a Walking, Running, or Cycling session inside the Exercise screen.'}
          </p>
          <ul className="list-disc pl-5 text-sm text-[#4A5568] space-y-1.5 pt-1">
            <li>
              {isBn
                ? 'ব্যবহারের উদ্দেশ্য: লাইভ ম্যাপে রুট আঁকা এবং দূরত্ব, গতি ও আনুমানিক ক্যালোরি হিসাব করা।'
                : 'Purpose: to draw your route on the live map and calculate distance, speed, and estimated calories.'}
            </li>
            <li>
              {isBn
                ? 'ব্যাকগ্রাউন্ড ট্র্যাকিং নেই: Pause বা Finish চাপা মাত্রই GPS ট্র্যাকিং বন্ধ হয়। আপনার অজান্তে বা ব্যাকগ্রাউন্ডে লোকেশন নেওয়া হয় না।'
                : 'No background tracking: GPS stops immediately when you Pause, Finish, or leave the workout screen.'}
            </li>
            <li>
              {isBn
                ? 'রুট সংরক্ষণ: Finish চাপলে সংরক্ষিত রুটটি (অক্ষাংশ, দ্রাঘিমাংশ, সময় ও নির্ভুলতা) শুধু আপনার ডিভাইসের localStorage-এ সেভ হয়।'
                : 'Storage: saved route points (latitude, longitude, timestamp, and accuracy) remain exclusively in your device’s localStorage.'}
            </li>
            <li>
              {isBn
                ? 'Wake Lock API: ট্র্যাকিং চলাকালীন স্ক্রিন চালু রাখার জন্য ব্রাউজার সমর্থন করলে Screen Wake Lock অনুরোধ করা হয়; এটি কোনো ব্যক্তিগত তথ্য সংগ্রহ করে না।'
                : 'Wake Lock API: when supported, the Screen Wake Lock API may be used during an active workout solely to keep your screen awake. It collects no data.'}
            </li>
          </ul>
        </section>

        {/* 3. Third-Party Services */}
        <section className="surface-card rounded-2xl p-5 space-y-2.5">
          <h2 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
            <Globe className="w-4.5 h-4.5 text-[#123B70]" strokeWidth={2.1} />
            <span>
              {isBn
                ? '৩. থার্ড-পার্টি সেবা ও প্রযুক্তিগত তথ্য'
                : '3. Third-Party Services & Technical Data'}
            </span>
          </h2>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'নিচের থার্ড-পার্টি সেবাগুলো অ্যাপের নির্দিষ্ট ফিচার চালানোর সময় আপনার ডিভাইস থেকে সরাসরি অনুরোধ পায় এবং স্বাভাবিক ইন্টারনেট প্রযুক্তিগত তথ্য (যেমন IP ঠিকানা, ব্রাউজারের ধরন/User-Agent ও রেফারার) গ্রহণ করতে পারে:'
              : 'The following third-party services are contacted directly by your browser for specific features and may receive standard technical data such as your IP address, browser user-agent, and referrer:'}
          </p>
          <div className="space-y-2.5 pt-1">
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5">
              <div className="text-sm font-bold text-[#123B70]">OpenStreetMap (tile.openstreetmap.org)</div>
              <p className="text-xs sm:text-sm text-[#4A5568] mt-1 leading-relaxed">
                {isBn
                  ? 'ব্যায়ামের লাইভ ম্যাপ বা সংরক্ষিত রুট দেখার সময় OpenStreetMap থেকে ম্যাপ টাইল লোড হয়। এর ফলে আপনি যে এলাকার ম্যাপ দেখছেন সেই ভৌগোলিক এলাকা ও আপনার IP ঠিকানা ম্যাপ সার্ভারে প্রকাশিত হয়।'
                  : 'When viewing the live workout map or a saved route, map tiles are fetched from OpenStreetMap. Tile requests expose the map area you are viewing along with standard technical data such as your IP address.'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5">
              <div className="text-sm font-bold text-[#123B70]">YouTube (img.youtube.com, youtube-nocookie.com, youtube.com)</div>
              <p className="text-xs sm:text-sm text-[#4A5568] mt-1 leading-relaxed">
                {isBn
                  ? 'Learn Exercise সেকশনে ভিডিও থাম্বনেইল YouTube থেকে লোড হয় এবং ভিডিও চালানোর সময় প্রাইভেসি-এনহ্যান্সড youtube-nocookie.com এম্বেড ব্যবহার করা হয়। সরাসরি YouTube-এ খুললে YouTube-এর নিজস্ব গোপনীয়তা নীতি প্রযোজ্য হবে।'
                  : 'The Learn Exercise section loads video thumbnails from img.youtube.com and plays videos via privacy-enhanced youtube-nocookie.com embeds. Opening a video directly on youtube.com is governed by YouTube’s own privacy policy.'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5">
              <div className="text-sm font-bold text-[#123B70]">Firebase Authentication & Cloud Firestore (Google)</div>
              <p className="text-xs sm:text-sm text-[#4A5568] mt-1 leading-relaxed">
                {isBn
                  ? 'আপনি ঐচ্ছিকভাবে অ্যাকাউন্ট তৈরি বা লগইন করলে Firebase Authentication আপনার লগইন, ইমেইল যাচাই ও পাসওয়ার্ড রিসেট পরিচালনা করে। Cloud Firestore-এ শুধু নাম, মোট XP এবং দৈনিক XP কাউন্টার/ইভেন্ট সংরক্ষিত হয়। Google Firebase-এর নিজস্ব গোপনীয়তা নীতি প্রযোজ্য।'
                  : 'If you optionally create an account or sign in, Firebase Authentication handles sign-in, email verification, and password resets. Cloud Firestore stores only your display name, total XP, and daily XP counters/events. Governed by Google Firebase’s privacy policy.'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5">
              <div className="text-sm font-bold text-[#123B70]">Google Fonts (fonts.googleapis.com, fonts.gstatic.com)</div>
              <p className="text-xs sm:text-sm text-[#4A5568] mt-1 leading-relaxed">
                {isBn
                  ? 'অ্যাপের বাংলা ও ইংরেজি ফন্ট (Hind Siliguri ও Plus Jakarta Sans) দেখাতে Google Fonts ব্যবহার করা হয়। ফন্ট লোডের সময় Google আপনার IP ঠিকানা ও ব্রাউজার সম্পর্কিত সাধারণ প্রযুক্তিগত তথ্য পেতে পারে।'
                  : 'Webfonts (Hind Siliguri and Plus Jakarta Sans) are loaded from Google Fonts, which receives standard technical request data such as your IP address and browser user-agent.'}
              </p>
            </div>
            <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5">
              <div className="text-sm font-bold text-[#123B70]">Gemini AI API (Optional Journal Reflection Prompts)</div>
              <p className="text-xs sm:text-sm text-[#4A5568] mt-1 leading-relaxed">
                {isBn
                  ? 'আপনি যখন গ্রোথ সেন্টারে "প্রম্পট তৈরি করুন" বাটনে চাপেন, তখন শুধু নির্বাচিত মুড, ঐচ্ছিক ছোট নোট এবং সাধারণ পরিসংখ্যান (সম্পন্নের হার, চেক-ইন সংখ্যা, ব্যায়ামের মিনিট ও স্ট্রিক) আমাদের সার্ভারের মাধ্যমে Gemini API-তে পাঠানো হয়। আপনার ইমেইল, খরচ বা GPS রুট কখনোই পাঠানো হয় না।'
                  : 'Only when you tap "Generate Prompts" in Growth Center, your selected mood, optional short note, and anonymized progress counts (completion %, check-ins, workout minutes, water intake, and streak) are sent through our server to the Gemini API. Your email, expenses, and GPS routes are never sent.'}
              </p>
            </div>
          </div>
        </section>

        {/* 4. Other Data Collection Check */}
        <section className="surface-card rounded-2xl p-5 space-y-2.5">
          <h2 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
            <Database className="w-4.5 h-4.5 text-[#18A66A]" strokeWidth={2.1} />
            <span>
              {isBn
                ? '৪. অন্যান্য ডেটা সংগ্রহ (কোড যাচাইয়ের ভিত্তিতে)'
                : '4. Other Data Collection'}
            </span>
          </h2>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'My Day অ্যাপে কোনো বিজ্ঞাপন SDK, অ্যানালিটিক্স ট্র্যাকার, পেমেন্ট প্রসেসর বা নিজস্ব পুশ নোটিফিকেশন সার্ভার নেই। আপনার ব্যক্তিগত খরচ, টাস্ক, জার্নাল নোট বা GPS রুট কখনোই ক্লাউড ডেটাবেসে পাঠানো হয় না।'
              : 'My Day contains no advertising SDKs, no analytics trackers, no payment processors, and no custom push notification server. Your personal expenses, tasks, journal notes, and GPS workout routes are never sent to the cloud database.'}
          </p>
        </section>

        {/* 5. Deleting Data & Account */}
        <section className="surface-card rounded-2xl p-5 space-y-2.5">
          <h2 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
            <Trash2 className="w-4.5 h-4.5 text-[#DC2626]" strokeWidth={2.1} />
            <span>
              {isBn
                ? '৫. কীভাবে আপনার ডেটা ও অ্যাকাউন্ট মুছে ফেলবেন'
                : '5. How to Delete Your Data & Account'}
            </span>
          </h2>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'আপনি যেকোনো সময় আপনার লোকাল ডেটা এবং (লগইন করা থাকলে) ক্লাউড অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলতে পারেন:'
              : 'You can permanently delete both your local device data and (if signed in) your cloud account at any time:'}
          </p>
          <ol className="list-decimal pl-5 text-sm text-[#4A5568] space-y-1.5">
            <li>
              {isBn
                ? 'ক্লাউড অ্যাকাউন্ট মুছতে: Profile (প্রোফাইল) পেজে গিয়ে "অ্যাকাউন্ট মুছুন" বোতামে চাপুন, নিরাপত্তার জন্য পুনরায় লগইন করুন এবং DELETE লিখে নিশ্চিত করুন। এতে আপনার Firebase Auth অ্যাকাউন্ট, লিডারবোর্ডের নাম/XP এবং সব XP রেকর্ড স্থায়ীভাবে মুছে যাবে।'
                : 'Delete cloud account: open Profile, tap "Delete Account", re-authenticate when prompted, and type DELETE to confirm. This permanently removes your Firebase Auth account, leaderboard entry, and all cloud XP records.'}
            </li>
            <li>
              {isBn
                ? 'লোকাল ডেটা মুছতে: Settings (সেটিংস) > Data (ডেটা) থেকে "সব ডেটা রিসেট করুন" চাপ দিয়ে নিশ্চিত করুন।'
                : 'Delete local data: open Settings > Data and tap "Reset all data", then confirm.'}
            </li>
            <li>
              {isBn
                ? 'অথবা ব্রাউজারের Settings থেকে এই সাইটের Local Storage / Site Data ক্লিয়ার করতে পারেন।'
                : 'Alternatively, clear this site’s Local Storage / Site Data in your browser settings.'}
            </li>
          </ol>
        </section>

        {/* 6. Contact */}
        <section className="surface-card rounded-2xl p-5 space-y-2">
          <h2 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
            <Mail className="w-4.5 h-4.5 text-[#2468C9]" strokeWidth={2.1} />
            <span>{isBn ? '৬. যোগাযোগ' : '6. Contact'}</span>
          </h2>
          <p className="text-sm text-[#4A5568] leading-relaxed">
            {isBn
              ? 'এই গোপনীয়তা নীতি সম্পর্কে কোনো প্রশ্ন বা মতামত থাকলে যোগাযোগ করুন:'
              : 'If you have any questions about this Privacy Policy, please contact:'}
          </p>
          <a
            href="mailto:shayedafride@gmail.com"
            className="inline-flex items-center gap-2 text-sm font-bold text-[#2468C9] hover:underline"
          >
            <Mail className="w-4 h-4" strokeWidth={2} />
            <span>shayedafride@gmail.com</span>
          </a>
        </section>
      </main>
    </div>
  );
}

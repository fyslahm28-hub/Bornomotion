# BornoMotion Studio — Licence System Status

**Repo:** https://github.com/fyslahm28-hub/Bornomotion  
**Local:** `~/workspace/bornomotion-studio`  
**Foysal-এর নির্দেশ:** নতুন app-এর জন্য সম্পূর্ণ আগের BornoMotion-এর মতো licence system।

## লক্ষ্য
- `ABNG-XXXX-XXXX-XXXX` key
- এক key = এক device
- Admin key তৈরি, বাতিল, device reset ও delete
- Bengali licence gate ও retry
- ৩ দিন offline grace
- বিদ্যমান BMU/BMA licence system মুছে ফেলা নয়; additive ভাবে পাশাপাশি রাখা

## অগ্রগতি
- Repo clone ও প্রাথমিক inspection: সম্পূর্ণ
- বাস্তবায়ন: শুরু হচ্ছে
- Test/build: অপেক্ষমাণ
- Commit/push/build delivery: Foysal-কে দেখিয়ে অনুমতির পর

## Audit finding
- বিদ্যমান BMU/BMA licence server API-নির্ভর; backend URL না থাকলে Android gate আটকে যায়।
- AdminLicensePanel server admin token ছাড়া খোলে না, যদিও Firebase owner sign-in আছে।
- Firestore `licenses` collection-এর schema আলাদা; তাই ABNG-এর জন্য আলাদা `legacyLicenses` collection ব্যবহার হবে, বিদ্যমান schema/rules অক্ষত থাকবে।
- আগের আচরণ: ABNG key, SHA-256 doc ID, Anonymous UID binding, transaction, Bengali error/retry, ৩ দিন offline grace, admin create/cancel/reactivate/reset/delete ও masked list।

## Foysal-এর নতুন সিদ্ধান্ত
- বর্তমান BMU/BMA licence key/system user-facing প্রধান পথ নয়।
- নতুন app-এ ABNG system-ই একমাত্র user-facing licence gate।
- বর্তমান কোনো key migrate/reuse হবে না; নতুন app-এর জন্য নতুন ABNG key তৈরি হবে।
- পুরনো BMU/BMA code delete করা হয়নি; dormant/পাশাপাশি রাখা হয়েছে।

## বাস্তবায়ন সম্পূর্ণ (local)
- ABNG normalize/format/mask/generate, SHA-256 document ID, `legacyLicenses` collection।
- Firebase Anonymous Auth UID দিয়ে এক key = এক device, transaction binding, Bengali error ও “আবার যাচাই করুন” retry।
- শেষ সফল যাচাই থেকে ৩ দিন offline grace; cancelled/invalid/other-device নিশ্চিত হলে grace নয়।
- Owner email/password sign-in-এর পর ABNG admin: customer/count দিয়ে key তৈরি, একবার full key + copy/screenshot সতর্কতা, masked list/totals, cancel/reactivate, device reset, দুই-চাপে delete।
- Firestore rules: anonymous শুধু নির্দিষ্ট hash doc get ও সীমিত binding/lastSeen update; list নয়। Verified owner/admin CRUD/list।
- Settings licence dashboard-এ masked ABNG key; পুরনো renewal/server-config user-facing পথ dormant।

## Test
- `npm run test:legacy`: ৭/৭ PASS।
- `npm run lint`: PASS।
- `npx eslint firestore.rules`: PASS।
- `npm run build`: PASS (বিদ্যমান chunk-size warning আছে)।
- 360px browser mock: ABNG placeholder, BMU reject, ABNG admin render, horizontal overflow ০, page error নেই।

## Owner-only Firebase ধাপ (live করা হয়নি)
1. এই নতুন app-এর Firebase project-এ Authentication → Sign-in method → Anonymous enable।
2. Email/Password enable এবং verified owner user নিশ্চিত করা।
3. আপডেট করা `firestore.rules` deploy।
4. তারপর owner admin থেকে নতুন ABNG key তৈরি করে ফোনে activation যাচাই।

## সীমাবদ্ধতা
- Live Firebase/Anonymous/Auth/rules deploy ও আসল key দিয়ে ফোন যাচাই বাকি।
- App Check enforcement চালু থাকলে secondary legacy Firebase app-এর token আচরণ live যাচাই করতে হবে।
- কোনো commit/push/GitHub/Firebase live change/build delivery হয়নি।
- Push আটকে আছে: browser-এর foysalahamad102-devAppQ account-এর fyslahm28-hub/Bornomotion repo-তে write access নেই; কোনো commit/build হয়নি।

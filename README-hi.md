# dsh-checkpoint-rewind

[![npm](https://img.shields.io/npm/v/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![CI](https://img.shields.io/github/actions/workflow/status/PerryLink/dsh-checkpoint-rewind/ci.yml?branch=main&label=CI&style=flat-square&labelColor=2B3245)](https://github.com/PerryLink/dsh-checkpoint-rewind/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-3366CC?style=flat-square&labelColor=2B3245)](LICENSE)
[![npm downloads](https://img.shields.io/npm/dm/dsh-checkpoint-rewind?style=flat-square&labelColor=2B3245&color=CB3837)](https://www.npmjs.com/package/dsh-checkpoint-rewind)
[![dshfind](https://dshfind.com/api/badge/PerryLink/dsh-checkpoint-rewind?metric=downloads)](https://dshfind.com/plugins/PerryLink/dsh-checkpoint-rewind?ref=badge)

**“चरण N पर वापस जाएँ” को एक कमांड में बदलें — वर्कस्पेस, कॉन्फ़िग और सेशन के त्रि-स्तरीय चेकपॉइंट, एक अनुमोदित लेनदेन में रोलबैक।**
*DeepSeek Harness के लिए एकीकृत चेकपॉइंट: `/checkpoint` और `/rewind` के माध्यम से वन-शॉट रोलबैक के साथ सेशन, वर्कस्पेस और कॉन्फ़िग के त्रि-स्तरीय स्नैपशॉट, ऑटो-इंटरवल स्नैपशॉट, पेयरवाइज़ डिफ़ के साथ सेटिंग्स टाइमलाइन और आधिकारिक सेशन-फ़ॉर्क रीप्ले।*

<!-- automd:compat -->
DSH `>=0.4.0-rc.1 <0.5.0-0` (सत्यापित `v0.4.0-rc.1`) · Node `>=24.9.0 <25 || >=26.13.1` · Apache-2.0 · सामुदायिक प्लगइन, DeepSeek से संबद्ध नहीं · [简体中文](README.md) | [English](README-en.md) | [繁體中文](README-zh-TW.md) | [日本語](README-ja.md) | [한국어](README-ko.md) | **हिन्दी** | [Español](README-es.md) | [Português](README-pt.md) | [Français](README-fr.md) | [Deutsch](README-de.md) | [Русский](README-ru.md)
<!-- /automd:compat -->

<!-- automd:npm-downloads -->
> npm कुल डाउनलोड: **26,510** (2026-08-14 से 2026-12-21, [आधिकारिक API](https://api.npmjs.org/downloads/point/2026-08-14:2026-12-21/dsh-checkpoint-rewind); npm आधिकारिक गणना, CI/मिरर/बॉट सहित)
<!-- /automd:npm-downloads -->

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

![Real screenshot of DeepSeek Harness Web UI Settings -> Checkpoints timeline](docs/assets/dsh-checkpoint-rewind-hero-real.png)

## अवलोकन

`dsh-checkpoint-rewind` DeepSeek Harness के लिए **त्रि-स्तरीय एकीकृत चेकपॉइंट** — वर्कस्पेस फ़ाइलें, प्लगइन कॉन्फ़िगरेशन और सेशन कर्सर — कैप्चर करता है। परिवर्तनकारी टूल चलने से पहले, यह साइड-इफ़ेक्ट-मुक्त स्नैपशॉट लेता है (`git stash create` / `commit-tree` को प्राथमिकता देता है, और git के बाहर हार्डलिंक-डिड्यूप्ड इंक्रीमेंटल `copy` पर फ़ॉलबैक करता है)। `/rewind` पर, यह फ़ेल-क्लोज़्ड पुष्टिकरण गेट से गुजरता है, एक गार्ड चेकपॉइंट सहेजता है, फ़ाइलें और कॉन्फ़िग पुनर्स्थापित करता है, और `Session.readonlyView().fork` के माध्यम से एक नया चाइल्ड सेशन फ़ॉर्क करता है — जिससे मूल सेशन इतिहास अपरिवर्तित रहता है।

## त्वरित शुरुआत

### 1. प्लगइन इंस्टॉल करें

```sh
dsh plugin --profile web add dsh-checkpoint-rewind
```

शून्य बिल्ड चरण के साथ शुद्ध ESM; वेब UI में **Settings → Checkpoints** टाइमलाइन टैब शामिल है।

### 2. अपने प्रोफ़ाइल में माउंट करें

चेकपॉइंट स्टोरेज होस्ट की `storageDomain` सेवा पर निर्भर करता है (`web` प्रोफ़ाइल में पहले से शामिल):

```yaml
- insert:
    - id: checkpoint-rewind
      name: dsh-checkpoint-rewind
      config:
        provider: auto
        confirmVia: auto
```

### 3. रोलबैक कैप्चर और प्रीव्यू करें

```text
> /checkpoint note "refactor baseline"
> /rewind list brief
> /rewind preview 1
> /rewind 1
```

## मुख्य क्षमताएँ

- **त्रि-स्तरीय एकीकृत स्नैपशॉट**: वर्कस्पेस स्थिति (git ट्री SHA या कॉपी मैनिफ़ेस्ट), सेशन कर्सर (`seq` + टर्न सीमा) और कॉन्फ़िग स्नैपशॉट को स्रोत (`manual`, `auto`, `guard`, `mutation`) टैग के साथ रिकॉर्ड करता है।
- **चार कैप्चर ट्रिगर**: पूर्व-परिवर्तन लिसनर (`fs/write-intent`, `fs/edit-intent`, `tools/pre-execute`), स्वचालित चरण/अंतराल स्नैपशॉट (`autoCheckpoint`), मैन्युअल `/checkpoint` या `checkpoint` टूल, और अनिवार्य प्री-रीवाइंड गार्ड चेकपॉइंट।
- **प्रति-सेशन मोनोटोनिक शॉर्ट नंबर**: प्रत्येक चेकपॉइंट को प्रति-सेशन मोनोटोनिक पूर्णांक (`#1`, `#2`, …) मिलता है जिसे प्रूनिंग या `/rewind clear` के बाद कभी पुनः उपयोग नहीं किया जाता, जिससे UUID प्रीफ़िक्स की अस्पष्टता समाप्त होती है।
- **फ़ॉर्क किया गया सेशन रीवाइंड**: मूल सेशन को सुरक्षित रखते हुए चेकपॉइंट सीमा तक नए चाइल्ड सेशन में रीप्ले करने के लिए `Session.readonlyView().fork` का उपयोग करता है।
- **सेटिंग्स टाइमलाइन और चयनात्मक पुनर्स्थापना**: वेब UI **Plugins → Checkpoints** टैब प्रति-फ़ाइल चेकबॉक्स के साथ पेयरवाइज़ या साइड-बाई-साइड डिफ़ दिखाता है (`/rewind … --files` के समकक्ष)।

## यह कैसे काम करता है

![dsh-checkpoint-rewind architecture: pre-mutation triggers, git/copy providers, confirmation gate, guard checkpoint, and three-state restore](docs/assets/dsh-checkpoint-rewind-flow-v5-light.svg)

1. प्रीपेंड पास-थ्रू लिसनर `ProviderRegistry` (अनरेफ़रेंस्ड git ऑब्जेक्ट या इंक्रीमेंटल हार्डलिंक कॉपी) के माध्यम से वर्कस्पेस स्नैपशॉट कैप्चर करते हैं और मेटाडेटा को `checkpoints` स्टोरेज डोमेन में सहेजते हैं।
2. `/rewind preview <target>` बिना प्रॉम्प्ट किए या डिस्क बदले केवल-पठन मोड में प्रभावित और पोस्ट-चेकपॉइंट फ़ाइलों की गणना करता है।
3. `/rewind [workspace|session|config|all] <target>` फ़ेल-क्लोज़्ड पुष्टिकरण गेट (`userQuestions` या `approval`) लागू करता है, गार्ड चेकपॉइंट लिखता है, फ़ाइलें व कॉन्फ़िग पुनर्स्थापित करता है और सेशन फ़ॉर्क करता है। पूर्ण अनुबंधों के लिए [ARCHITECTURE.md](ARCHITECTURE.md) देखें।

## कमांड, टूल और UI

| सतह | प्रकार | उद्देश्य |
|---|---|---|
| `/checkpoint [note <text>\|list\|diff <a> <b>]` | स्लैश कमांड | वैकल्पिक नोट के साथ मैन्युअल त्रि-स्तरीय चेकपॉइंट बनाएँ, सूची देखें या तुलना करें |
| `/rewind [workspace\|session\|config\|all] <target>` | स्लैश कमांड | शॉर्ट नंबर, id प्रीफ़िक्स, `step <N>`, या `latest` द्वारा अनुमोदित रोलबैक (`--files` समर्थित) |
| `/rewind list [brief]` / `preview <target>` / `diff <a> <b>` / `clear [--all]` | स्लैश कमांड | शॉर्ट नंबर, केवल-पठन प्रभाव प्रीव्यू, पेयरवाइज़ डिफ़ देखें या रिकॉर्ड साफ़ करें |
| `checkpoint` | मॉडल टूल | जोखिम भरे बदलावों से पहले एजेंट को लेबल किया गया चेकपॉइंट लेने की अनुमति दें |
| `Plugins → Checkpoints` | वेब सेटिंग्स टैब | विज़ुअल टाइमलाइन, `pairwise` / `side-by-side` डिफ़ और प्रति-फ़ाइल चयनात्मक पुनर्स्थापना |

## कॉन्फ़िगरेशन

नीचे दी गई तालिका 8 सबसे सामान्य सेटिंग्स को कवर करती है। सभी 20 कुंजियों और डिफ़ॉल्ट के लिए [docs/configuration.md](docs/configuration.md) देखें।

| कुंजी | डिफ़ॉल्ट | विवरण |
|---|---|---|
| `enabled` | `true` | मुख्य टॉगल; `false` कमांड, लिसनर और प्रदाताओं को हटा देता है |
| `provider` | `'auto'` | स्नैपशॉट बैकएंड: `auto` (उपलब्ध होने पर git, अन्यथा copy), `git`, या `copy` |
| `maxSnapshots` | `50` | प्रति सेशन रखे जाने वाले अधिकतम चेकपॉइंट (सबसे पुराने पहले हटाए जाते हैं) |
| `maxSnapshotBytes` | `536870912` (512 MiB) | वैश्विक इंक्रीमेंटल बाइट सॉफ्ट कोटा (प्रत्येक सक्रिय सेशन का नवीनतम हमेशा रखा जाता है) |
| `confirmVia` | `'auto'` | पुष्टिकरण चैनल: `auto` (`userQuestions` पहले), `userQuestions`, या `approval` |
| `preRewindCheckpoint` | `'warn'` | पुनर्स्थापना से पहले गार्ड चेकपॉइंट नीति: `warn`, `require`, या `off` |
| `workspaceRestore` | `'restore'` | वर्कस्पेस पुनर्स्थापना मोड: `restore` (सुरक्षित ओवरराइट) या `reset-hard` (वैकल्पिक) |
| `autoCheckpoint.enabled` | `true` | `step/start` पर स्वचालित अंतराल स्नैपशॉट |

## सुरक्षा सीमाएँ, अनुमतियाँ और ज्ञात सीमाएँ

- **शून्य नेटवर्क, फ़ेल-क्लोज़्ड पुष्टिकरण**: `network:none`, `workspace:read/write`, `git:read/write`, `snapshot-storage:write`, `session-log:read`, और `settings:write` घोषित करता है। यदि पुष्टिकरण अनुपलब्ध या अस्वीकृत है, तो कुछ भी नहीं बदला जाता। [PRIVACY.md](PRIVACY.md) और [SECURITY.md](SECURITY.md) देखें।
- **गैर-विनाशकारी डिफ़ॉल्ट**: `workspaceRestore: 'restore'` केवल स्नैपशॉट में ट्रैक किए गए पथों को ओवरराइट करता है, चेकपॉइंट के बाद बनी फ़ाइलों को सुरक्षित रखता है, और `HEAD`, git इंडेक्स या reflog को कभी नहीं छूता।
- **Git GC विंडो**: अनरेफ़रेंस्ड git स्नैपशॉट ऑब्जेक्ट होस्ट के `git gc` (`gc.pruneExpire`, डिफ़ॉल्ट 2 सप्ताह) के अधीन होते हैं। पुनर्स्थापना पहले `git cat-file -e` जाँचती है और प्रून हो जाने पर स्पष्ट त्रुटि देती है।
- **चयनात्मक पुनर्स्थापना दायरा**: `--files` के लिए `selectiveRestore: true` और `workspaceRestore: 'restore'` आवश्यक है (`reset-hard` के साथ असंगत)।

## संगतता

- **DeepSeek Harness**: `>=0.4.0-rc.1 <0.5.0-0` (आधिकारिक `Session.readonlyView().fork` और `checkpoints` प्रोजेक्शन)।
- **Node.js**: `>=24.9.0 <25 || >=26.13.1`।
- **Cordis / Schemastery**: `@deepseek-ai/cordis ^4.0.5-alpha.1 || ~4.2.0-alpha.4`, `@deepseek-ai/schemastery ^3.18.5-alpha.1 || ~3.20.0-alpha.4`।
- **शुद्ध ESM**: बिना किसी नेटिव निर्भरता के Linux, macOS और Windows पर चलता है।

## एक्सटेंशन और उन्नत उपयोग

- **लाइव प्रदाता विकल्प**: `gitBin`, `snapshotDir`, `excludeGlobs`, और `verifyByHash` में बदलाव प्रोफ़ाइल पुनरारंभ किए बिना उपयोग के समय लाइव पढ़े जाते हैं।
- **किसी भी रीवाइंड को पूर्ववत करें**: प्रत्येक अनुमोदित `/rewind` एक प्री-रीवाइंड गार्ड चेकपॉइंट (`rewind guard: <id>`) रिकॉर्ड करता है; रोलबैक को पलटने के लिए `/rewind <guard-id>` चलाएँ।
- **हेडलेस इंटीग्रेशन सूट**: git और copy दोनों प्रदाताओं को एंड-टू-एंड सत्यापित करने के लिए `npm run test:integration` (`test/integration/rewind-headless.mjs`) चलाएँ।

## अक्सर पूछे जाने वाले प्रश्न

**क्या यह `git commit` की जगह लेता है?**
नहीं। `dsh-checkpoint-rewind` अनरेफ़रेंस्ड git ऑब्जेक्ट या इंक्रीमेंटल कॉपी का उपयोग करने वाला सूक्ष्म-स्तरीय सेशन सुरक्षा जाल है जो कमिट इतिहास को नहीं छूता; दीर्घकालिक इतिहास के लिए सामान्य git कमिट का उपयोग जारी रखें।

**`git reset --hard` डिफ़ॉल्ट क्यों नहीं है?**
सुरक्षित ओवरराइट (`restore`) चेकपॉइंट के बाद बनी फ़ाइलों के साथ-साथ आपके git इंडेक्स और reflog की रक्षा करता है। यदि आप स्पष्ट रूप से पोस्ट-चेकपॉइंट फ़ाइलें हटाना चाहते हैं, तभी `workspaceRestore: 'reset-hard'` चुनें।

**क्या मैं किसी टर्न के मध्य चरण पर रीवाइंड कर सकता हूँ?**
फ़ाइल पुनर्स्थापना चरण-स्तरीय है (`/rewind step <N>` नवीनतम स्नैपशॉट `<= N` चुनता है), जबकि सेशन रीप्ले DeepSeek Harness द्वारा समर्थित टर्न सीमा पर फ़ॉर्क होता है।

## इकोसिस्टम और इंटरऑपरेबिलिटी

- जब भी कोई डिलीवरी गेट रीवर्क फ़्लैग करे, तो स्वच्छ बेसलाइन चेकपॉइंट पर लौटने के लिए **[dsh-doublecheck](https://github.com/PerryLink/dsh-doublecheck)** के साथ जोड़ें।
- कमांड/फ़ाइल नीति गेटिंग को त्वरित रोलबैक सुरक्षा के साथ जोड़ने के लिए **[dsh-permission-rules](https://github.com/PerryLink/dsh-permission-rules)** के साथ जोड़ें।
- सभी 99 PerryLink DSH प्लगइन के पूर्ण कैटलॉग के लिए [docs/family.md](docs/family.md) देखें।

## विकास और लाइसेंस

```sh
npm test
npm run check
```

[CHANGELOG.md](CHANGELOG.md), [ARCHITECTURE.md](ARCHITECTURE.md), और [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) देखें। [Apache-2.0](LICENSE) के तहत लाइसेंस प्राप्त।

<!-- automd:footer -->
<!-- /automd:footer -->

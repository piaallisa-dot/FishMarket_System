/* =====================================================
   FISHMARKET CONNECT — LANGUAGE (English / Tagalog)

   How it works:
   - In index.html, text that can be translated has
     data-i18n="key" (or data-i18n-placeholder="key").
   - The English text stays in the HTML. This file only
     holds the TAGALOG version of each key.
   - In JavaScript use:  t("key", "English text")
   To add a translation, add a line to TL below.
===================================================== */

(function () {
    const LANG_KEY = "fishMarketLang";

    const TL = {
        /* Common */
        "common.back": "Bumalik",
        "common.continue": "Magpatuloy",
        "common.delete": "Burahin",
        "common.hide": "Itago",
        "common.show": "Ipakita",
        "common.installApp": "📲 I-install ang FishMarket Connect app",
        "common.optional": "(hindi required)",
        "common.recommended": "(inirerekomenda)",

        /* Login */
        "auth.tagline": "Bumili at magbenta ng sariwang isda sa Occidental Mindoro.",
        "auth.usernameOrEmail": "Username o Email",
        "auth.usernameOrEmailPh": "Ilagay ang username o email mo",
        "auth.password": "Password",
        "auth.passwordPh": "Ilagay ang password",
        "auth.passwordMinPh": "Hindi bababa sa 6 na character",
        "auth.confirmPassword": "Kumpirmahin ang Password",
        "auth.confirmPh": "Ulitin ang password mo",
        "auth.forgotLink": "Nakalimutan ang password?",
        "auth.login": "Mag-log In",
        "auth.noAccount": "Wala ka pang account?",
        "auth.register": "Mag-register",
        "auth.adminQ": "Administrator?",
        "auth.adminLink": "Buksan ang Admin Portal",

        /* Forgot password */
        "forgot.title": "Nakalimutan ang Password",
        "forgot.sub1": "Ilagay ang username o email mo. Magpapadala kami ng 6-digit code sa email mo.",
        "forgot.sub2": "Ilagay ang 6-digit code mula sa email mo at gumawa ng bagong password.",
        "forgot.sendCode": "Ipadala ang Code",
        "forgot.code": "6-digit Code",
        "forgot.newPassword": "Bagong Password",
        "forgot.reset": "Palitan ang Password",
        "forgot.resend": "Magpadala ng bagong code",
        "forgot.back": "← Bumalik sa Log In",
        "forgot.sent": "Kung may tugmang account, nagpadala kami ng 6-digit code sa email nito. Tingnan ang inbox at spam folder.",
        "forgot.noEmail": "Hindi pa naka-set up ang pag-reset ng password sa email. Makipag-ugnayan sa administrator para ma-reset ang password mo.",
        "forgot.done": "Napalitan na ang password mo. Naka-log in ka na.",

        /* Register */
        "reg.title": "Gumawa ng Account",
        "reg.sub": "Sumali sa FishMarket Connect",
        "reg.iWant": "Gusto kong…",
        "reg.buyTitle": "Bumili ng isda",
        "reg.buyDesc": "Buyer · makita ang sariwang huli, presyo at mga palengke",
        "reg.sellTitle": "Ibenta ang huli ko",
        "reg.sellDesc": "Seller / Mangingisda · kailangan ng valid fisherfolk ID at pag-apruba ng admin",
        "reg.account": "Account",
        "reg.username": "Username",
        "reg.usernamePh": "Gumawa ng username",
        "reg.email": "Email Address",
        "reg.emailPh": "Ilagay ang email mo",
        "reg.details": "Iyong Detalye",
        "reg.sellerDetails": "Detalye para sa Verification ng Seller",
        "reg.verifyNote": "🛡️ Susuriin ng administrator ang detalye at valid ID mo bago maipakita sa buyers ang isda mo.",
        "reg.fullName": "Buong Pangalan",
        "reg.mobile": "Mobile Number",
        "reg.municipality": "Munisipyo",
        "reg.selectMunicipality": "Pumili ng munisipyo",
        "reg.business": "Pangalan ng Tindahan / Negosyo",
        "reg.barangay": "Barangay",
        "reg.fishr": "FishR Registration No.",
        "reg.fishrPh": "Makikita sa BFAR FishR ID mo",
        "reg.boat": "Pangalan ng Bangka",
        "reg.association": "Samahan ng Mangingisda",
        "reg.certify": "Kinukumpirma kong totoo ang mga detalyeng ito at rehistradong mangingisda ako.",
        "reg.create": "Gumawa ng Account",
        "reg.haveAccount": "May account ka na?",

        /* Valid ID */
        "id.type": "Valid Fisherfolk ID",
        "id.choose": "Piliin ang ID mo",
        "id.upload": "Mag-upload ng malinaw na litrato ng ID mo",
        "id.uploadHint": "Required · hindi maaaprubahan ng admin ang seller na walang valid ID",
        "id.change": "Palitan ang litrato",
        "id.privacy": "🔒 Ang administrator lang ang makakakita ng ID mo. Hindi ito ipinapakita sa buyers.",
        "id.needTitle": "I-upload ang valid fisherfolk ID mo",
        "id.resendTitle": "Magpadala ng bagong valid ID",
        "id.send": "Ipadala ang ID para ma-verify",
        "id.sent": "Naipadala na ang ID mo. Hintayin ang pagsusuri ng administrator.",
        "id.t.fishr": "FishR ID (BFAR Fisherfolk Registration)",
        "id.t.mao": "Sertipikasyon mula sa Municipal Agriculture Office",
        "id.t.assoc": "ID ng Samahan / Kooperatiba ng Mangingisda",
        "id.t.brgy": "Barangay Certification bilang Mangingisda",
        "id.t.boatr": "BoatR / Rehistro ng Bangkang Pangisda",

        /* Pending seller */
        "pending.title": "Hinihintay ang Verification",
        "pending.rejectedTitle": "Hindi Naaprubahan ang Verification",
        "pending.msg": "Salamat sa pag-register! Sinusuri ng administrator ang detalye at ID mo. Makakapagbenta ka na kapag naaprubahan ang account mo.",
        "pending.needIdMsg": "I-upload ang valid fisherfolk ID mo. Hindi maaaprubahan ng administrator ang account mo kung wala ito.",
        "pending.rejectedMsg": "Hindi na-verify ng administrator ang seller account mo. Puwede kang magpadala ng bagong valid ID sa ibaba.",
        "pending.name": "Pangalan",
        "pending.mobile": "Mobile",
        "pending.location": "Lokasyon",
        "pending.fishr": "FishR No.",
        "pending.validId": "Valid ID",
        "pending.noId": "Hindi pa naka-upload",
        "pending.status": "Status",
        "pending.statusPending": "Sinusuri pa",
        "pending.statusRejected": "Hindi naaprubahan",
        "pending.reason": "Dahilan",
        "pending.check": "Tingnan ang Status Ko",
        "pending.approved": "Verified na ang seller account mo! Maligayang pagdating sa FishMarket Connect.",

        /* Roles */
        "role.buyer": "Buyer",
        "role.buyerPlain": "Buyer",
        "role.seller": "✔ Verified Seller",
        "role.fisherfolk": "Mangingisda",

        /* Header + menu */
        "header.location": "📍 Mamburao, Occidental Mindoro",
        "nav.menu": "Menu",
        "nav.home": "Home",
        "nav.market": "Sariwang Huli",
        "nav.prices": "Presyo ng Isda",
        "nav.buyers": "Casa / Mamimili",
        "nav.map": "Mapa ng mga Palengke",
        "nav.report": "Magbenta ng Huli",
        "nav.analytics": "Mga Ulat Ko",
        "nav.chatbot": "AI Assistant",
        "nav.settings": "Settings",

        /* Home */
        "home.welcome": "Maligayang pagdating, {name}!",
        "home.sellerSub": "Ang iyong FishMarket Connect seller dashboard",
        "home.buyerSub": "Maghanap ng sariwang isda mula sa mga verified na mangingisda",
        "home.highest": "Pinakamataas na Presyo",
        "home.lowest": "Pinakamababang Presyo",
        "home.viewPrice": "Tingnan ang presyo →",
        "home.totalCatch": "Kabuuang Huli",
        "home.viewReports": "Tingnan ang mga ulat →",
        "home.buyerLocations": "Lokasyon ng Mamimili",
        "home.viewBuyerMap": "Tingnan sa mapa →",
        "home.freshAvailable": "Sariwang Huli na Available",
        "home.seeAllFish": "Tingnan lahat ng isda →",
        "home.verifiedSellers": "Verified na Seller",
        "home.checkedByAdmin": "Mangingisdang sinuri ng admin",
        "home.bestPrice": "Pinakamurang Presyo Ngayon",
        "home.noListings": "Wala pang naka-post",
        "home.fishMarkets": "Mga Palengke",
        "home.viewMarketMap": "Tingnan ang mapa →",
        "home.latestCatch": "Pinakabagong Huli",
        "home.seeAll": "Tingnan lahat →",
        "home.nearbyMarkets": "Mga Kalapit na Palengke",
        "home.featuredBuyers": "Mga Tampok na Mamimili",

        /* Fresh catch */
        "market.title": "Sariwang Huli",
        "market.sub": "Isdang naka-post ng mga verified na mangingisda. Tawagan o i-text ang seller para bumili.",
        "market.searchPh": "Maghanap ng isda, seller o barangay...",
        "market.allFish": "Lahat ng isda",
        "market.allTowns": "Lahat ng munisipyo",
        "market.count1": "{n} listing",
        "market.countN": "{n} listing",
        "market.kgAvailable": "{kg} kg ang available",
        "market.perKilo": "kada kilo",
        "market.noLocation": "Walang nakalagay na lokasyon",
        "market.caught": "Nahuli noong",
        "market.sellingAt": "Ibinebenta sa:",
        "market.call": "Tumawag",
        "market.text": "Mag-text",
        "market.noPhoto": "Wala pang litrato",
        "market.noMatch": "Walang isdang tugma sa hinanap mo.",
        "market.empty": "Wala pang naka-post na huli. Bumalik ulit mamaya!",
        "market.tip": "💡 Paalala: Makipagkita sa seller sa pampublikong palengke o daungan, at suriin muna ang isda bago magbayad.",

        /* Prices */
        "prices.title": "Presyo ng Isda",
        "prices.sub": "Reference na presyo kada kilo sa bawat palengke. Kumpirmahin pa rin ang presyo sa mismong palengke.",
        "prices.searchPh": "Maghanap ng isda...",
        "prices.live": "Live · na-check {time}",
        "prices.loading": "Kinukuha ang presyo…",
        "prices.liveChanged": "Na-update ang presyo ng isda ({n})",
        "prices.allMarkets": "Lahat ng palengke",
        "prices.fish": "Isda",
        "prices.source": "Pinagmulan",
        "prices.noPrice": "Wala pang presyo",
        "prices.updated": "Na-update",
        "prices.none": "Walang nakitang presyo ng isda.",
        "prices.count": "{n} isda",
        "prices.lastUpdated": "Huling update: {date}",
        "prices.note": "Ang mga presyo ay reference mula sa DA Bantay Presyo, PSA at BFAR, at ina-update ng admin ng FishMarket Connect. Puwedeng mas mataas o mas mababa ang aktwal na presyo depende sa laki, kasariwaan at supply.",

        /* Buyers / map */
        "buyers.title": "Mga Casa / Mamimili ng Isda",
        "buyers.sub": "Maghanap ng puwedeng bumili ng isda mo sa Mamburao.",
        "buyers.searchPh": "Maghanap ng mamimili o lokasyon...",
        "map.title": "Lokasyon ng mga Palengke",
        "map.sub": "Hanapin ang mga palengke at daungan sa iba't ibang lugar.",
        "map.search": "Hanapin ang Lokasyon",

        /* Seller report */
        "report.title": "Magbenta / Mag-ulat ng Huli",
        "report.sub": "Makikita ng buyers ang huli mo sa Sariwang Huli hanggang markahan mo itong nabenta na.",
        "report.name": "Pangalan ng Mangingisda",
        "report.species": "Uri ng Isda",
        "report.selectFish": "Pumili ng isda",
        "report.quantity": "Dami (kg)",
        "report.price": "Presyo kada kilo (₱)",
        "report.where": "Saan mo ibebenta (Mamimili / Casa / Palengke)",
        "report.date": "Petsa ng Huli",
        "report.contact": "Contact Number para sa Buyers",
        "report.contactHint": "Ito ang tatawagan o ite-text ng buyers tungkol sa huling ito.",
        "report.notes": "Tala",
        "report.notesPh": "hal. Bagong huli kaninang umaga, puwedeng i-deliver sa malapit",
        "report.photo": "Litrato ng Huli Mo",
        "report.photoTake": "Kumuha o pumili ng litrato",
        "report.photoHint": "Mas pinagkakatiwalaan ng buyers ang may malinaw na litrato ng isda",
        "report.photoRemove": "✕ Alisin ang litrato",
        "report.submit": "I-post ang Huli Ko",
        "report.mine": "Mga Na-post Kong Huli",
        "report.available": "Available sa buyers",
        "report.sold": "Nabenta na",
        "report.markSold": "Markahang Nabenta",
        "report.markAvailable": "Markahang Available",
        "report.sellingAt": "Ibinebenta sa",
        "report.contactShort": "Contact",
        "report.fisherfolkL": "Mangingisda",
        "report.addressL": "Address",
        "report.noAddress": "Walang address",
        "report.priceL": "Presyo",
        "report.dateL": "Petsa",
        "report.totalL": "Kabuuan",
        "report.notesL": "Tala",
        "report.none": "Wala ka pang na-post na huli.",
        "report.deleteConfirm": "Burahin ang ulat na ito?",
        "report.saved": "Na-post na ang huli mo! Makikita na ito ng buyers sa Sariwang Huli.",
        "report.saveError": "Hindi na-save ang ulat.",

        /* Analytics */
        "analytics.title": "Mga Ulat at Analytics Ko",
        "analytics.totalReports": "Kabuuang Ulat",
        "analytics.avgPrice": "Average na Presyo",
        "analytics.totalSales": "Kabuuang Benta",
        "analytics.bySpecies": "Dami ng Huli bawat Uri ng Isda",
        "analytics.recent": "Mga Bagong Ulat",

        /* Chatbot */
        "chat.title": "FishMarket AI Assistant",
        "chat.sub": "Magtanong tungkol sa presyo ng isda, mamimili at mga ulat ng huli.",
        "chat.hello": "Kumusta! Paano kita matutulungan ngayon? Puwede kang magtanong tungkol sa presyo ng isda, mga mamimili, at mga ulat ng huli.",
        "chat.ph": "Magtanong tungkol sa FishMarket Connect...",
        "chat.send": "Ipadala",
        "chat.disclaimer": "Puwedeng magkamali ang sagot ng AI. Kumpirmahin ang mahalagang impormasyon sa palengke.",

        /* Settings */
        "settings.title": "Settings",
        "settings.sub": "Pamahalaan ang account mo, ang itsura ng app, at ang wika.",
        "settings.username": "Username",
        "settings.appearance": "Itsura",
        "settings.appearanceHelp": "Pumili ng maliwanag o madilim na itsura.",
        "settings.light": "Maliwanag",
        "settings.dark": "Madilim",
        "settings.language": "Wika",
        "settings.languageHelp": "Piliin ang wika ng app.",
        "settings.password": "Palitan ang Password",
        "settings.currentPassword": "Kasalukuyang Password",
        "settings.savePassword": "I-save ang Bagong Password",
        "settings.passwordSaved": "Napalitan na ang password mo.",
        "settings.app": "App",
        "settings.appHelp": "I-install ang FishMarket Connect sa cellphone o computer mo para mabilis mabuksan.",
        "settings.version": "FishMarket Connect · Mamburao, Occidental Mindoro",
        "settings.session": "Session",
        "settings.logoutHelp": "Mag-log out sa account mo sa device na ito.",
        "settings.logout": "Mag-log Out",
        "settings.logoutConfirm": "Sigurado ka bang gusto mong mag-log out?",


        /* Messages from the server (key = English text) */
        "srv.Please choose Buyer or Seller.": "Pumili muna kung Buyer o Seller.",
        "srv.Username must be 3–30 letters, numbers or underscores.": "Ang username ay dapat 3–30 letra, numero o underscore (_).",
        "srv.Enter a valid email address.": "Maglagay ng tamang email address.",
        "srv.Password must be at least 6 characters.": "Ang password ay dapat hindi bababa sa 6 na character.",
        "srv.Enter your full name.": "Ilagay ang buong pangalan mo.",
        "srv.Enter a valid mobile number (e.g. 09171234567).": "Maglagay ng tamang mobile number (hal. 09171234567).",
        "srv.Choose your municipality.": "Pumili ng munisipyo mo.",
        "srv.Enter your barangay.": "Ilagay ang barangay mo.",
        "srv.Enter your FishR registration number.": "Ilagay ang FishR registration number mo.",
        "srv.Choose the type of your valid fisherfolk ID.": "Piliin ang uri ng valid fisherfolk ID mo.",
        "srv.Upload a photo of your valid fisherfolk ID.": "Mag-upload ng litrato ng valid fisherfolk ID mo.",
        "srv.Please confirm that your details are true.": "Kumpirmahin muna na totoo ang mga detalye mo.",
        "srv.Username already exists.": "May gumagamit na ng username na ito.",
        "srv.Email already registered.": "May account na gamit ang email na ito.",
        "srv.Incorrect username or password.": "Mali ang username o password.",
        "srv.Please enter your username/email and password.": "Ilagay ang username/email at password mo.",
        "srv.Enter your username or email.": "Ilagay ang username o email mo.",
        "srv.The code is wrong or has expired. Please request a new code.": "Mali o expired na ang code. Humingi ng bagong code.",
        "srv.New password must be at least 6 characters.": "Ang bagong password ay dapat hindi bababa sa 6 na character.",
        "srv.Your current password is incorrect.": "Mali ang kasalukuyang password mo.",
        "srv.Could not send the code right now. Please try again later.": "Hindi maipadala ang code ngayon. Subukan ulit mamaya.",
        "srv.Password reset by email is not set up yet. Please contact the administrator to reset your password.": "Hindi pa naka-set up ang pag-reset ng password sa email. Makipag-ugnayan sa administrator para ma-reset ang password mo.",
        "srv.Enter a valid contact number for buyers (e.g. 09171234567).": "Maglagay ng tamang contact number para sa buyers (hal. 09171234567).",
        "srv.Please complete all fields correctly.": "Pakikumpleto nang tama ang lahat ng field.",
        "srv.Your seller account is still waiting for admin verification.": "Hinihintay pa ng seller account mo ang verification ng admin.",
        "srv.You can only change your own reports.": "Sariling ulat mo lang ang puwede mong baguhin.",
        "srv.You can only delete your own reports.": "Sariling ulat mo lang ang puwede mong burahin.",
        "srv.Please log in again.": "Mag-log in ulit.",
        "srv.The picture could not be read. Please choose another picture.": "Hindi mabasa ang litrato. Pumili ng iba.",
        "srv.Only JPG, PNG or WEBP pictures are allowed.": "JPG, PNG o WEBP na litrato lang ang puwede.",
        "srv.Report not found.": "Hindi nakita ang ulat.",
        "srv.Account not found. Please log in again.": "Hindi nakita ang account. Mag-log in ulit.",

        /* Errors */
        "err.server": "Hindi maabot ang server. Tingnan ang internet connection mo at subukan ulit.",
        "err.chooseRole": "Pumili muna kung Buyer o Seller.",
        "err.username": "Letra, numero at underscore (_) lang ang puwede sa username.",
        "err.passwordMatch": "Hindi magkatugma ang mga password.",
        "err.needId": "Mag-upload ng litrato ng valid fisherfolk ID mo.",
        "err.loginEmpty": "Ilagay ang username/email at password mo.",
        "err.loginWrong": "Mali ang username o password.",
        "err.chooseImage": "Pumili ng litrato (picture file).",
        "err.tooBig": "Masyadong malaki ang litrato. Pumili ng mas maliit.",
        "err.pictureOpen": "Hindi mabuksan ang litratong ito. Gumamit ng JPG o PNG.",
        "err.fields": "Pakikumpleto nang tama ang lahat ng field."
    };

    let lang = "en";
    try {
        lang = localStorage.getItem(LANG_KEY) === "tl" ? "tl" : "en";
    } catch (e) {}

    function format(text, vars) {
        if (!vars) return text;
        return String(text).replace(/\{(\w+)\}/g, (match, name) =>
            vars[name] !== undefined ? vars[name] : match
        );
    }

    function t(key, english, vars) {
        const text = lang === "tl" && TL[key] !== undefined ? TL[key] : english;
        return format(text, vars);
    }

    function apply() {
        document.documentElement.lang = lang === "tl" ? "tl" : "en";

        document.querySelectorAll("[data-i18n]").forEach(el => {
            if (el.dataset.i18nEn === undefined) el.dataset.i18nEn = el.textContent.trim();
            const key = el.dataset.i18n;
            el.textContent = lang === "tl" && TL[key] !== undefined ? TL[key] : el.dataset.i18nEn;
        });

        document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
            if (el.dataset.i18nPhEn === undefined) el.dataset.i18nPhEn = el.placeholder;
            const key = el.dataset.i18nPlaceholder;
            el.placeholder = lang === "tl" && TL[key] !== undefined ? TL[key] : el.dataset.i18nPhEn;
        });

        document.querySelectorAll("[data-set-lang]").forEach(button => {
            const active = button.dataset.setLang === lang;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", active);
        });
    }

    function setLanguage(next) {
        lang = next === "tl" ? "tl" : "en";
        try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}

        apply();

        // Let the app re-draw text made by JavaScript
        if (typeof window.refreshTranslatedContent === "function") {
            window.refreshTranslatedContent();
        }
    }

    window.FMI18N = { t, apply, setLanguage, get lang() { return lang; } };

    document.addEventListener("click", event => {
        const button = event.target.closest("[data-set-lang]");
        if (button) setLanguage(button.dataset.setLang);
    });

    apply();
})();

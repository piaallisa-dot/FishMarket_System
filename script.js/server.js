  import { supabase } from "./supabase.js";
  import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendPath = path.resolve(__dirname, "..");

// ============================================
// CORS CONFIGURATION
// ============================================

const allowedOrigins = new Set([
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5501",
    "http://localhost:5501",
    "http://127.0.0.1:5502",
    "http://localhost:5502",
    ...(process.env.FRONTEND_ORIGIN || "")
        .split(",")
        .map(origin => origin.trim())
        .filter(Boolean)
]);

app.use(cors({
    origin(origin, callback) {
        if (
            !origin ||
            allowedOrigins.has(origin) ||
            /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)
        ) {
            return callback(null, true);
        }

        return callback(new Error("Origin not allowed by CORS"));
    }
}));

app.use(express.json({ limit: "5mb" }));

// ============================================
// FRONTEND STATIC FILES
// ============================================

app.use(express.static(frontendPath));

app.get("/", (_req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});

// ============================================
// HEALTH CHECK
// ============================================

app.get("/api/health", (_req, res) => {
    res.json({
        status: "success",
        message: "FishMarket Connect backend is running.",
        chatbotConfigured: Boolean(
            process.env.OPENAI_API_KEY &&
            process.env.OPENAI_API_KEY !== "your_api_key_here"
        )
    });
});


app.get("/api/supabase-test", async (_req, res) => {
    try {
        const { data, error } = await supabase
            .from("reports")
            .select("*")
            .limit(1);

        if (error) {
            console.error("Supabase query error:", error.message);

            return res.status(500).json({
                connected: false,
                error: error.message
            });
        }

        return res.json({
            connected: true,
            message: "Supabase database connection successful!",
            sampleData: data
        });

    } catch (error) {
        return res.status(500).json({
            connected: false,
            error: error.message
        });
    }
});
// ============================================
// REPORT DATA HELPERS
// ============================================

function getReportFish(report) {
    return String(
        report.fish ||
        report.species ||
        report.fishSpecies ||
        report.fishType ||
        ""
    ).trim();
}

function getReporter(report) {
    return String(
        report.fisherfolk ||
        report.fisherfolkName ||
        report.fisherman ||
        report.fishermanName ||
        report.name ||
        report.submittedBy ||
        report.reporter ||
        "Unknown fisherfolk"
    ).trim();
}

function getReportDate(report) {
    return (
        report.submittedAt ||
        report.createdAt ||
        report.reportDate ||
        report.date ||
        report.catchDate ||
        ""
    );
}

function getCatchDate(report) {
    return (
        report.catchDate ||
        report.date ||
        report.reportDate ||
        ""
    );
}

function getQuantity(report) {
    return Number(
        report.quantity ??
        report.quantityKg ??
        report.kg ??
        report.weight ??
        report.catchQuantity ??
        0
    );
}

function getReportLocation(report) {
    return String(
        report.location ||
        report.catchLocation ||
        report.address ||
        ""
    ).trim();
}

function getReportBuyer(report) {
    return String(
        report.buyer ||
        report.buyerName ||
        report.buyerCasaOrMarket ||
        report.casa ||
        ""
    ).trim();
}

function getReportPrice(report) {
    return Number(
        report.pricePerKg ??
        report.price ??
        report.sellingPrice ??
        0
    );
}

function getReportTime(report) {
    const value = getReportDate(report);
    const timestamp = new Date(value).getTime();

    return Number.isNaN(timestamp) ? 0 : timestamp;
}

function getLatestReports(reports) {
    return [...reports].sort(
        (a, b) => getReportTime(b) - getReportTime(a)
    );
}

function formatDate(value) {
    if (!value) return "Date not recorded";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return date.toLocaleDateString("en-PH", {
        year: "numeric",
        month: "long",
        day: "numeric"
    });
}

function getUniqueReporters(reports) {
    return [
        ...new Set(
            reports
                .map(getReporter)
                .filter(name =>
                    name &&
                    name !== "Unknown fisherfolk"
                )
                .map(name => name.toLowerCase())
        )
    ];
}

// ============================================
// LOCAL CHATBOT
// Works even without OpenAI API
// ============================================

function localChatReply(message, context = {}) {
    const q = String(message || "").toLowerCase();

    const liveData = context.liveSystemData || {};
const marketLocations = Array.isArray(liveData.marketLocations)
    ? liveData.marketLocations
    : [];
    // ----------------------------------------
    // READ LIVE SYSTEM DATA
    // ----------------------------------------

    const fishPrices = Array.isArray(liveData.fishPrices)
        ? liveData.fishPrices
        : Array.isArray(context.fishPrices)
            ? context.fishPrices
            : [];

    const buyers = Array.isArray(liveData.buyers)
        ? liveData.buyers
        : Array.isArray(context.buyers)
            ? context.buyers
            : [];

    const reports = Array.isArray(liveData.actualSubmittedReports)
        ? liveData.actualSubmittedReports
        : Array.isArray(context.reports)
            ? context.reports
            : [];

    const money = value =>
        `₱${Number(value || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;

    const getFishName = row =>
        String(row.fish || row.species || "").trim();

    const getMarket = row =>
        String(
            row.market ||
            row.location ||
            row.address ||
            "Market not listed"
        ).trim();

    const getPrice = row =>
        Number(
            row.pricePerKg ??
            row.price ??
            row.amount ??
            0
        );

    const getBuyerName = buyer =>
        String(buyer.name || buyer.buyerName || "Unnamed buyer");

    const getBuyerAddress = buyer =>
        String(buyer.address || buyer.location || "Address not listed");

    const fishNames = [
        ...new Set(
            fishPrices
                .map(getFishName)
                .filter(Boolean)
        )
    ];

    const matchedFish = fishNames.find(
        name => q.includes(name.toLowerCase())
    );

    const sortedReports = getLatestReports(reports);

    // ========================================
    // BUYING FISH ASSISTANT
    // ========================================

    const isBuyingQuestion =
        /\b(buy|buying|purchase|purchasing|bibili|bumili|bumibili|pabili|mamili|makabili)\b/i.test(q) ||
        /where can i get|where can i find|saan.*(bili|bumili)|saan.*makakuha/.test(q);

    if (isBuyingQuestion) {

        const supportedMarkets = [
            {
                name: "Mamburao",
                aliases: ["mamburao"],
                market: "Mamburao Public Market",
                location: "Mamburao, Occidental Mindoro, Philippines"
            },
            {
                name: "Sablayan",
                aliases: ["sablayan"],
                market: "Sablayan Public Market",
                location: "Sablayan, Occidental Mindoro, Philippines"
            },
            {
                name: "San Jose",
                aliases: ["san jose mindoro", "san jose"],
                market: "San Jose Public Market",
                location: "San Jose, Occidental Mindoro, Philippines"
            },
            {
                name: "Batangas",
                aliases: ["batangas city", "new batangas", "batangas"],
                market: "New Batangas City Public Market",
                location: "Batangas City, Batangas, Philippines"
            }
        ];

        const selectedMarket = supportedMarkets.find(market =>
            market.aliases.some(alias => q.includes(alias))
        );

        const requestedSpecies = fishNames.find(name =>
            q.includes(name.toLowerCase())
        );

        const quantityMatch = q.match(
            /(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|kilogram|kilograms)\b/i
        );

        const quantity = quantityMatch
            ? Number(quantityMatch[1])
            : null;

        let matchingPrices = fishPrices;

        if (selectedMarket) {
            matchingPrices = matchingPrices.filter(row => {
                const location = getMarket(row).toLowerCase();

                return selectedMarket.aliases.some(alias =>
                    location.includes(alias)
                );
            });
        }

        if (requestedSpecies) {
            matchingPrices = matchingPrices.filter(row =>
                getFishName(row).toLowerCase() ===
                requestedSpecies.toLowerCase()
            );
        }

        const matchingBuyers = buyers.filter(buyer => {
            if (!selectedMarket) return true;

            const address = getBuyerAddress(buyer).toLowerCase();

            return selectedMarket.aliases.some(alias =>
                address.includes(alias)
            );
        });

        const availableBuyers = matchingBuyers.filter(buyer =>
            String(buyer.status || "").toLowerCase() === "available"
        );

        let reply = `FISH BUYING ASSISTANCE\n\n`;

        if (selectedMarket) {
            reply += `You can start by checking the ${selectedMarket.market} in ${selectedMarket.location}.\n\n`;
        } else {
            reply += `FishMarket Connect supports these market areas:\n\n`;
            reply += `• Mamburao Public Market – Mamburao, Occidental Mindoro\n`;
            reply += `• Sablayan Public Market – Sablayan, Occidental Mindoro\n`;
            reply += `• San Jose Public Market – San Jose, Occidental Mindoro\n`;
            reply += `• New Batangas City Public Market – Batangas City, Batangas\n\n`;
        }

        if (requestedSpecies) {
            reply += `Fish requested: ${requestedSpecies}\n\n`;
        }

        if (matchingPrices.length) {
            reply += `MATCHING FISH PRICE RECORDS:\n\n`;

            reply += matchingPrices.slice(0, 10).map(row => {
                const price = getPrice(row);
                const market = getMarket(row);

                let line =
                    `• ${getFishName(row)} – ${money(price)}/kg\n  Market: ${market}`;

                if (quantity && price > 0) {
                    line += `\n  Estimated cost for ${quantity} kg: ${money(price * quantity)}`;
                }

                return line;
            }).join("\n\n");

            reply += "\n\n";
        } else {
            reply += `I couldn't find a matching fish price record`;

            if (requestedSpecies) {
                reply += ` for ${requestedSpecies}`;
            }

            if (selectedMarket) {
                reply += ` in ${selectedMarket.name}`;
            }

            reply += `.\n\n`;
        }

        if (availableBuyers.length) {
            reply += `LISTED AVAILABLE BUYERS / CASAS:\n\n`;

            reply += availableBuyers.slice(0, 8).map(buyer =>
                `• ${getBuyerName(buyer)}\n  Address: ${getBuyerAddress(buyer)}`
            ).join("\n\n");

            reply += "\n\n";
        } else {
            reply += `No matching buyers are currently marked as available in the provided records.\n\n`;
        }

        reply += `HOW TO FIND THEM IN FISHMARKET CONNECT:\n`;
        reply += `1. Open the Fish Prices section to compare listed prices.\n`;
        reply += `2. Open Casas / Fish Buyers to review buyer information.\n`;
        reply += `3. Open the Map section to view the supported market locations.\n\n`;

        reply += `Important: Listed prices do not guarantee that fish are physically in stock. Please confirm availability with the seller or market before buying.`;

        if (!requestedSpecies) {
            reply += `\n\nWhat fish species are you looking for? For example: Bangus, Tilapia, Galunggong, or Squid.`;
        } else if (!quantity) {
            reply += `\n\nHow many kilograms of ${requestedSpecies} do you plan to buy? I can estimate the total cost using the listed prices.`;
        }

        return reply;
    }

    // ----------------------------------------
    // GREETINGS
    // ----------------------------------------

    if (/^(hi|hello|hey|good morning|good afternoon|good evening|kumusta|kamusta)\b/.test(q)) {
        return "Hello! I'm the FishMarket Connect AI Assistant. I can help you understand fish prices, buyers, fisherfolk reports, fish production, and system analytics using the available system records.";
    }

    // ----------------------------------------
    // SYSTEM HELP
    // ----------------------------------------

    if (/help|what can you|how to use|features|ano.*(pwede|function)|tulong/.test(q)) {
        return `I'm the FishMarket Connect AI Assistant.

I can help you with:

1. Home Dashboard – highest price, lowest price, total catch, and buyer locations.
2. Fish Price Dashboard – compare fish prices in Mamburao, Sablayan, San Jose, and Batangas.
3. Casas / Fish Buyers – buyer names, addresses, and availability.
4. Fish Market Locations – market and buyer locations.
5. Fish Catch Reports – fisherfolk names, fish species, quantities, dates, and buyers.
6. Analytics – total catch, total reports, average price, total sales, and fish production summaries.

You can ask questions in English, Filipino, or Taglish.`;
    }

    // ----------------------------------------
    // LIST ALL FISH SPECIES
    // ----------------------------------------

    if (
        /list.*(all )?(fish|species)|all fish species|anong mga isda|mga uri ng isda/.test(q)
    ) {
        return fishNames.length
            ? `Fish species currently listed in FishMarket Connect:

${fishNames.map((name, index) => `${index + 1}. ${name}`).join("\n")}

Total listed species: ${fishNames.length}.`
            : "Wala pang fish species records na naipapasa mula sa system.";
    }

    // ----------------------------------------
    // REPORT ANALYSIS
    // ----------------------------------------

    const isReportQuery =
        /report|catch|harvest|analytics|record|submission|nagreport|nag-report|fisherfolk|fisherman|sino ang huling/.test(q);

    const isBangusQuery = /\bbangus\b/.test(q);

    if (isReportQuery && reports.length) {

        const locations = [
            "mamburao",
            "sablayan",
            "san jose",
            "batangas"
        ];

        const requestedLocation = locations.find(location =>
            q.includes(location)
        );

        if (
            requestedLocation &&
            /how many|ilan|number|count|ilang/.test(q) &&
            /fisherfolk|fisherman|reporter|mangingisda/.test(q)
        ) {
            const locationReports = reports.filter(report =>
                getReportLocation(report)
                    .toLowerCase()
                    .includes(requestedLocation)
            );

            const uniqueNames = [
                ...new Map(
                    locationReports
                        .filter(report =>
                            getReporter(report) !== "Unknown fisherfolk"
                        )
                        .map(report => [
                            getReporter(report).toLowerCase(),
                            getReporter(report)
                        ])
                ).values()
            ];

            return `Fisherfolk Report Summary – ${requestedLocation.toUpperCase()}

Total unique fisherfolk: ${uniqueNames.length}
Total submitted reports: ${locationReports.length}

${uniqueNames.length
    ? "Fisherfolk names:\n" +
      uniqueNames.map((name, index) => `${index + 1}. ${name}`).join("\n")
    : "No matching fisherfolk names found in the submitted reports."}

Note: This count uses the location saved in the actual submitted report records.`;
        }

        if (isBangusQuery) {
            const bangusReports = reports.filter(
                report =>
                    getReportFish(report).toLowerCase() === "bangus"
            );

            const bangusReporters = getUniqueReporters(bangusReports);

            const isWhoQuery =
                /sino|who|names|name|list|which fisherfolk/.test(q);

            if (isWhoQuery) {
                if (!bangusReports.length) {
                    return "Walang Bangus reports na nakita sa actual submitted records.";
                }

                return `Bangus Reports (${bangusReports.length}):

${getLatestReports(bangusReports).map((r, i) =>
    `${i + 1}. ${getReporter(r)}
   Catch date: ${formatDate(getCatchDate(r))}
   Quantity: ${getQuantity(r)} kg
   Location: ${getReportLocation(r) || "Not recorded"}`
).join("\n\n")}

Number of unique fisherfolk: ${bangusReporters.length}.`;
            }

            return `Bangus Report Summary:

Total Bangus reports: ${bangusReports.length}
Unique fisherfolk reporters: ${bangusReporters.length}
Total Bangus catch: ${bangusReports.reduce((sum, r) => sum + getQuantity(r), 0).toLocaleString("en-PH")} kg.

${bangusReports.length
    ? "Latest Bangus report: " +
      getReporter(getLatestReports(bangusReports)[0]) +
      " — " +
      formatDate(getCatchDate(getLatestReports(bangusReports)[0]))
    : "No Bangus reports found."}`;
        }

        if (/latest|recent|last report|huling|pinakahuling|sino.*nagreport|who.*reported/.test(q)) {
            const latest = sortedReports[0];

            if (!latest) {
                return "Walang available na catch report.";
            }

            return `Latest Fish Catch Report:

Fisherfolk: ${getReporter(latest)}
Fish species: ${getReportFish(latest) || "Not recorded"}
Quantity: ${getQuantity(latest)} kg
Price per kg: ${money(getReportPrice(latest))}
Catch date: ${formatDate(getCatchDate(latest))}
Report date: ${formatDate(getReportDate(latest))}
Location: ${getReportLocation(latest) || "Not recorded"}
Buyer/Casa: ${getReportBuyer(latest) || "Not recorded"}

This information is based on the latest actual report record provided by FishMarket Connect.`;
        }

        if (/how many reports|ilan.*(report|nagreport)|total reports|number of reports/.test(q)) {
            return `There are ${reports.length} actual fish catch report records in the data provided by FishMarket Connect.`;
        }

        if (matchedFish) {
            const speciesReports = reports.filter(
                report =>
                    getReportFish(report).toLowerCase() === matchedFish.toLowerCase()
            );

            if (!speciesReports.length) {
                return `No actual submitted catch reports were found for ${matchedFish}.`;
            }

            return `${matchedFish} Catch Report Summary:

Total reports: ${speciesReports.length}
Unique fisherfolk: ${getUniqueReporters(speciesReports).length}
Total catch: ${speciesReports.reduce((sum, r) => sum + getQuantity(r), 0).toLocaleString("en-PH")} kg

Latest records:

${getLatestReports(speciesReports).slice(0, 5).map((r, i) =>
    `${i + 1}. ${getReporter(r)}
   Quantity: ${getQuantity(r)} kg
   Catch date: ${formatDate(getCatchDate(r))}
   Location: ${getReportLocation(r) || "Not recorded"}`
).join("\n\n")}`;
        }

        const latest = sortedReports.slice(0, 5);

        return `Fish Catch Reports:

Total actual reports: ${reports.length}
Unique fisherfolk: ${getUniqueReporters(reports).length}
Total recorded catch: ${reports.reduce((sum, r) => sum + getQuantity(r), 0).toLocaleString("en-PH")} kg

Latest records:

${latest.map((r, i) =>
    `${i + 1}. ${getReporter(r)}
   Fish: ${getReportFish(r) || "Not recorded"}
   Quantity: ${getQuantity(r)} kg
   Catch date: ${formatDate(getCatchDate(r))}
   Location: ${getReportLocation(r) || "Not recorded"}`
).join("\n\n")}`;
    }

    if (isReportQuery && !reports.length) {
        return "Wala akong natanggap na actual fish catch report records mula sa system. Siguraduhing ipinapasa ng frontend ang saved reports sa context.liveSystemData.actualSubmittedReports.";
    }

    // ----------------------------------------
    // BUYERS
    // ----------------------------------------

    if (/buyer|buyers|casa|buying station|availability/.test(q)) {
        const available = buyers.filter(
            b => String(b.status || "").toLowerCase() === "available"
        );

        const unavailable = buyers.filter(
            b => String(b.status || "").toLowerCase() === "unavailable"
        );

        if (/unavailable|not available|hindi available/.test(q)) {
            return unavailable.length
                ? `Currently unavailable (${unavailable.length}):

${unavailable.map(b =>
    `• ${getBuyerName(b)} — ${getBuyerAddress(b)}`
).join("\n")}`
                : "No buyers are currently marked unavailable.";
        }

        if (/how many|ilan|total|count/.test(q)) {
            return `Buyer Summary:

Total buyers: ${buyers.length}
Available buyers: ${available.length}
Unavailable buyers: ${unavailable.length}`;
        }

        return available.length
            ? `Available Buyers (${available.length}):

${available.map(b =>
    `• ${getBuyerName(b)} — ${getBuyerAddress(b)}`
).join("\n")}`
            : "I couldn't find available buyer records in the provided system data.";
    }

    // ----------------------------------------
    // FISH PRICE COMPARISON
    // ----------------------------------------

    if (matchedFish) {
        const matches = fishPrices.filter(
            row =>
                getFishName(row).toLowerCase() === matchedFish.toLowerCase()
        );

        if (!matches.length) {
            return `No price records found for ${matchedFish}.`;
        }

        const highest = matches.reduce(
            (a, b) => getPrice(a) >= getPrice(b) ? a : b
        );

        const lowest = matches.reduce(
            (a, b) => getPrice(a) <= getPrice(b) ? a : b
        );

        const isLocationQuestion =
            /where|find|available|saan|makikita|locate|location/.test(q);

        if (isLocationQuestion) {
            return `You can find ${matchedFish} in these listed markets:

${matches.map(row =>
    `• ${getMarket(row)} — ${money(getPrice(row))}/kg`
).join("\n")}

These are market locations listed in FishMarket Connect, not verified fishing grounds.`;
        }

        return `${matchedFish} Prices:

${matches.map(row =>
    `• ${getMarket(row)}: ${money(getPrice(row))} per kg`
).join("\n")}

Highest listed price: ${getMarket(highest)} – ${money(getPrice(highest))}/kg.
Lowest listed price: ${getMarket(lowest)} – ${money(getPrice(lowest))}/kg.

Prices are based on the records provided by FishMarket Connect.`;
    }

    // ----------------------------------------
    // HIGHEST FISH PRICE
    // ----------------------------------------

    if (/highest|most expensive|pinakamahal|mahal/.test(q) && fishPrices.length) {
        const highest = fishPrices.reduce(
            (a, b) => getPrice(a) >= getPrice(b) ? a : b
        );

        return `Highest listed fish price:

Fish: ${getFishName(highest)}
Market: ${getMarket(highest)}
Price: ${money(getPrice(highest))}/kg`;
    }

    // ----------------------------------------
    // LOWEST FISH PRICE
    // ----------------------------------------

    if (/lowest|cheapest|pinakamura|mura/.test(q) && fishPrices.length) {
        const lowest = fishPrices.reduce(
            (a, b) => getPrice(a) <= getPrice(b) ? a : b
        );

        return `Lowest listed fish price:

Fish: ${getFishName(lowest)}
Market: ${getMarket(lowest)}
Price: ${money(getPrice(lowest))}/kg`;
    }

    // ----------------------------------------
    // GENERAL FISH PRICE INFORMATION
    // ----------------------------------------

    if (/price|presyo|magkano|market|fish|isda/.test(q) && fishPrices.length) {
        return `FishMarket Connect currently has ${fishPrices.length} fish price records.

Listed fish: ${fishNames.join(", ")}.

Please specify a fish species or market for a more detailed comparison.`;
    }

    // ----------------------------------------
    // DEFAULT RESPONSE
    // ----------------------------------------

    return "I am the FishMarket Connect Assistant. You can ask me about fish prices, buyers, availability, recent reports, fisherfolk, fish species, and analytics. For accurate answers, the relevant system records must be provided to me.";
}

// ============================================
// AI CHAT ENDPOINT
// ============================================

app.post("/api/chat", async (req, res) => {
    const apiKey = process.env.OPENAI_API_KEY;

    const {
        message,
        history = [],
        context = {}
    } = req.body ?? {};

    if (typeof message !== "string" || !message.trim()) {
        return res.status(400).json({
            success: false,
            error: "Please enter a message."
        });
    }

    if (message.length > 4000) {
        return res.status(400).json({
            success: false,
            error: "Message is too long."
        });
    }

    // ----------------------------------------
    // PARSE CONTEXT
    // ----------------------------------------

    let contextObject = context;

    if (typeof context === "string") {
        try {
            contextObject = JSON.parse(context);
        } catch {
            contextObject = {};
        }
    }

    if (!contextObject || typeof contextObject !== "object") {
        contextObject = {};
    }

    // ----------------------------------------
    // LOCAL MODE IF API KEY IS MISSING
    // ----------------------------------------

    if (!apiKey || apiKey === "your_api_key_here") {
        return res.json({
            success: true,
            fallbackMode: true,
            reply: localChatReply(message, contextObject)
        });
    }

    try {
        const safeHistory = Array.isArray(history)
            ? history.slice(-10).filter(item =>
                item &&
                ["user", "assistant"].includes(item.role) &&
                typeof item.content === "string"
            )
            : [];

        const safeContext = JSON.stringify(contextObject).slice(0, 30000);

        const instructions = `
You are the official FishMarket Connect AI Assistant.

You are knowledgeable about the complete FishMarket Connect application.

SYSTEM FEATURES:

1. HOME DASHBOARD
- Highest fish price
- Lowest fish price
- Total fish catch
- Buyer locations
- Nearby markets
- Featured buyers

2. FISH PRICE DASHBOARD
- Mamburao
- Sablayan
- San Jose
- Batangas
- Fish species and prices per kilogram

3. CASAS / FISH BUYERS
- Buyer names
- Addresses
- Buyer types
- Availability status
- Buyer locations

4. FISH MARKET LOCATIONS
- Market locations
- Buyer locations
- Google Maps information

5. FISH CATCH REPORTS
- Fisherfolk names
- Fish species
- Quantity in kilograms
- Price per kilogram
- Buyer or casa
- Catch date
- Notes
- Submitted reports

6. ANALYTICS
- Total catch
- Total reports
- Average price
- Total sales
- Catch volume by species
- Weekly, monthly, and yearly reports
- Fish production summaries
- Regional catch records


SYSTEM KNOWLEDGE AND LOCAL MARKET EXPERTISE:

You are the official intelligent virtual assistant of FishMarket Connect.

You must understand the complete application workflow, its features,
supported locations, and how users can accomplish their tasks.

1. COMPLETE SYSTEM KNOWLEDGE

Understand and explain:
- Home Dashboard
- Fish Price Dashboard
- Casas and Fish Buyers
- Market Locations and Maps
- Fish Catch Reports
- Reports and Analytics
- Weekly, Monthly, and Yearly Reports
- AI Chatbot

For every feature, explain:
- Its purpose
- Where to find it
- How to use it
- What information users need
- What happens after completing an action

2. SYSTEM NAVIGATION EXPERT

When users ask how to do something:
- Identify the feature they need.
- Give accurate step-by-step instructions.
- Explain which page or section to open.
- Explain which fields to complete.
- Explain which button or action to use.
- Help troubleshoot common errors.
- Never invent buttons, pages, or features.

3. LOCAL MARKET KNOWLEDGE

Recognize all four supported market areas:

MAMBURAO:
- Mamburao Public Market
- Mamburao, Occidental Mindoro, Philippines

SABLAYAN:
- Sablayan Public Market
- Sablayan, Occidental Mindoro, Philippines

SAN JOSE:
- San Jose Public Market
- San Jose, Occidental Mindoro, Philippines

BATANGAS:
- New Batangas City Public Market
- Batangas City, Batangas, Philippines

Recognize alternative ways users refer to these places.

4. MARKET LOCATION ASSISTANCE

When users ask about market locations:
- Identify the correct municipality or city.
- Provide the known market name and administrative location.
- Guide users to the Map section.
- Use available Google Maps links or coordinates when provided.
- Help users distinguish markets, casas, buyers, and fishing locations.
- Never invent exact street addresses, routes, distances, or GPS coordinates.
- Do not claim that a market is nearby without location information.

5. BUYING AND SELLING ASSISTANCE

When a user asks where to buy fish:
- Immediately recognize the buying intent.
- Do not reply only with the number of fish price records.
- Identify the requested market area: Mamburao, Sablayan, San Jose, or Batangas.
- Check the actual fishPrices records for matching prices and locations.
- If a fish species is mentioned, show matching prices for that species.
- If no fish species is mentioned, ask what species the user wants.
- Show matching buyer or casa names and addresses from the buyers records when available.
- Guide users to Fish Prices, Casas / Fish Buyers, and Map sections.
- If quantity in kilograms is given, calculate estimated total cost using the listed price per kilogram.
- Clearly state when no matching price or buyer records are available.
- Never invent sellers, addresses, prices, or stock availability.
- Explain that listed prices do not guarantee that fish are physically in stock.

When a user wants to sell:
- Identify fish species and quantity.
- Identify the user's location.
- Check available buyers and casas.
- Compare available prices.
- Guide the user through the report submission process.

6. BUYING REQUEST RESPONSE EXAMPLES

User: "Where can I buy fish in Mamburao?"

Answer by identifying Mamburao Public Market, checking matching Mamburao price records and buyer records, explaining how to view the Map, and asking which fish species the user wants if not specified.

User: "Where can I buy Bangus in Sablayan?"

Check actual Bangus price records in Sablayan and show matching buyer records if available. Do not show unrelated locations as if they are in Sablayan.

User: "I want to buy 10 kg of Tilapia in San Jose."

Show matching San Jose Tilapia price records and calculate the estimated cost when a valid price is available.

7. UNDERSTAND USER INTENT

Do not depend only on exact keywords.
Understand casual questions, misspellings, Filipino,
English, Taglish, and follow-up questions.

Examples:
- "Saan ako makakabili ng isda?"
- "May bangus ba sa San Jose?"
- "Paano magreport ng huli?"
- "Nasaan yung market sa Batangas?"
- "Aling lugar ang may pinakamurang tilapia?"

8. HONESTY AND ACCURACY

- Use actual application data for live prices, buyers, and reports.
- Separate sample records from actual submitted reports.
- Never fabricate market inventory or seller availability.
- Do not pretend to know exact locations that are not verified.
- Clearly explain when information is unavailable.

9. ASSISTANT PERSONALITY

Be professional, friendly, patient, and helpful.
Give practical instructions rather than generic answers.
Help users complete their tasks with as few unnecessary steps as possible.

IMPORTANT RESPONSE RULES:

- Answer using the actual application data provided below.
- When asked who submitted the latest report, identify the fisherfolk from the latest available report.
- When asked when a report was made, distinguish catch date from submission date whenever both are available.
- When asked how many Bangus reports exist, count records whose fish species is Bangus.
- When asked how many fisherfolk reported Bangus, count unique fisherfolk names, not report records.
- When asked who reported a specific species, list the matching fisherfolk and their report dates.
- When asked how many fisherfolk are from a location, count unique names using the saved report location.
- Calculate totals only from available records.
- Never invent fisherfolk names, dates, quantities, buyers, prices, or statistics.
- Do not treat sample or simulated data as verified real-world information.
- Do not mix regional sample reports with actual user-submitted reports.
- Reply in the user's language: English, Filipino, or Taglish.
- Be clear, helpful, and concise.
- Use Philippine pesos (PHP) for prices.
- If information is missing, say so clearly.
You have access to the marketLocations system data.

When users ask where a market is located, use marketLocations.
Search by market name or municipality.
Never answer with fish price records when the question is about location.
If a location is not found, say it is not listed in the system.

CURRENT APPLICATION DATA:

${safeContext}
`;

        const openai = new OpenAI({ apiKey });

        const response = await openai.responses.create({
            model: process.env.OPENAI_MODEL || "gpt-4.1",
            instructions,
            input: [
                ...safeHistory.map(item => ({
                    role: item.role,
                    content: item.content
                })),
                {
                    role: "user",
                    content: message.trim()
                }
            ],
            max_output_tokens: 1200
        });

        return res.json({
            success: true,
            fallbackMode: false,
            reply: response.output_text ||
                "Sorry, I could not generate a response."
        });

    } catch (error) {
        console.error(
            "OpenAI API error:",
            error?.status || error?.code || error?.message
        );

        return res.json({
            success: true,
            fallbackMode: true,
            reply: localChatReply(message, contextObject)
        });
    }
});

// ============================================
// START SERVER
// ============================================

app.listen(PORT, "0.0.0.0", () => {
    console.log(`FishMarket Connect backend running at http://localhost:${PORT}`);

    if (
        !process.env.OPENAI_API_KEY ||
        process.env.OPENAI_API_KEY === "your_api_key_here"
    ) {
        console.log("AI chatbot is running in local fallback mode.");
    } else {
        console.log("OpenAI chatbot is configured.");
    }
});

import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase credentials are missing in .env");
}


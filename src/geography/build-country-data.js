
const fs = require("fs");
const API_KEY = process.env.RC_API_KEY;

const countries = [
    "Montenegro", "Namibia", "Algeria", "Vietnam", "Palau",
    "Iran", "Ghana", "Singapore", "Kuwait", "Djibouti",
    "Micronesia", "South Sudan", "Colombia", "Netherlands", "Chad",
    "Botswana", "Saint Lucia", "Bolivia", "Senegal", "Spain",
    "Burundi", "Zambia", "Latvia", "Yemen", "Venezuela",
    "Belgium", "Eritrea", "Brunei", "Vanuatu", "Ireland",
    "Bosnia and Herzegovina", "Kiribati", "Nicaragua", "Niger", "Norway",
    "Suriname", "Mongolia", "Taiwan", "Indonesia", "Switzerland",
    "Sudan", "Azerbaijan", "Israel", "The Bahamas", "Trinidad and Tobago",
    "Mauritania", "Portugal", "Georgia", "Uganda", "Czech Republic",
    "Antigua and Barbuda", "Guyana", "Thailand", "Mexico", "Grenada",
    "Argentina", "Honduras", "Saint Vincent and the Grenadines", "Myanmar", "Afghanistan",
    "Central African Republic", "Japan", "Malta", "Monaco", "Jordan",
    "Moldova", "Belarus", "Albania", "Cuba", "Palestine",
    "Democratic Republic of the Congo", "Bahrain", "Cameroon", "Cambodia", "Sierra Leone",
    "Poland", "Saudi Arabia", "Republic of the Congo", "Iceland", "Kosovo",
    "Cabo Verde", "Morocco", "Germany", "Gabon", "Mauritius",
    "Zimbabwe", "Marshall Islands", "Nauru", "Tanzania", "Samoa",
    "Luxembourg", "Finland", "Bangladesh", "Guatemala", "Maldives",
    "Papua New Guinea", "Kyrgyzstan", "Sri Lanka", "Comoros", "Pakistan",
    "Slovakia", "Lebanon", "Guinea-Bissau", "Paraguay", "San Marino",
    "China", "Italy", "Greece", "Liechtenstein", "Ethiopia",
    "Malaysia", "Haiti", "Eswatini", "El Salvador", "United Kingdom",
    "Tuvalu", "Serbia", "Panama", "Estonia", "Egypt",
    "Andorra", "Dominican Republic", "Syria", "Kazakhstan", "Jamaica",
    "Cyprus", "Ukraine", "Mali", "Denmark", "Vatican City",
    "United Arab Emirates", "Burkina Faso", "France", "Belize", "The Gambia",
    "Kenya", "Guinea", "Rwanda", "Austria", "Ecuador",
    "Qatar", "Australia", "Armenia", "Sao Tome and Principe", "Uruguay",
    "North Korea", "Russia", "North Macedonia", "Hungary", "Brazil",
    "Tajikistan", "Canada", "Seychelles", "India", "Chile",
    "Bhutan", "Lesotho", "Iraq", "Lithuania", "Angola",
    "Benin", "Somalia", "Malawi", "Togo", "Slovenia",
    "East Timor", "Mozambique", "Côte d'Ivoire", "Laos", "Nepal",
    "Saint Kitts and Nevis", "Croatia", "Costa Rica", "Barbados", "Turkmenistan",
    "South Korea", "South Africa", "Turkey", "Bulgaria", "Uzbekistan",
    "Sweden", "Liberia", "Oman", "Nigeria", "Dominica",
    "Solomon Islands", "Libya", "New Zealand", "Peru", "United States",
    "Madagascar", "Fiji", "Tonga", "Philippines", "Tunisia",
    "Equatorial Guinea", "Romania"
];

const aliases = {
    "The Bahamas": "Bahamas",
    "The Gambia": "Gambia",
    "Côte d'Ivoire": "Ivory Coast",
    "Czech Republic": "Czechia",
    "East Timor": "Timor-Leste",
    "Democratic Republic of the Congo": "DRC",
    "Republic of the Congo": "Congo",
    "Nauru": "Naoero",
    "Sao Tome and Principe": "São Tomé and Príncipe"
};

// rounding some country data to 3 sig figs
function round3(n) {
    return Number(n.toPrecision(3));
}

async function main() {
    const all = [];
    let offset = 0;
    let more = true;

    while (more) {
        const url = "https://api.restcountries.com/countries/v5?limit=100&offset=" + offset +
            "&response_fields=names.common,codes.alpha_2,codes.alpha_3,flag.emoji,continents,area.kilometers,population,borders,languages,currencies,timezones";
        const res = await fetch(url, { headers: { Authorization: "Bearer " + API_KEY } });
        if (!res.ok) {
            console.log("Error:", res.status, await res.text());
            return;
        }
        const json = await res.json();
        all.push(...json.data.objects);
        more = json.data.meta.more;
        offset = offset + 100;
    }
    console.log("Fetched", all.length, "records");

    const byName = {};
    const codeToName = {};
    for (const c of all) {
        byName[c.names.common] = c;
        codeToName[c.codes.alpha_3] = c.names.common;
    }

    const result = {};
    for (const name of countries) {
        let c = byName[name];
        if (!c && aliases[name]) {
            c = byName[aliases[name]];
        }

        if (c) {
            let population = 0;
            if (c.population) {
                population = round3(c.population);
            }

            let area = 0;
            if (c.area) {
                area = round3(c.area.kilometers);
            }

            let flag = "";
            if (c.flag) {
                flag = c.flag.emoji;
            }

            const neighbors = [];
            if (c.borders) {
                for (const code of c.borders) {
                    if (codeToName[code]) {
                        neighbors.push(codeToName[code]);
                    }
                }
            }

            let timezones = [];
            if (c.timezones) {
                timezones = c.timezones;
            }

            let languages = [];
            if (c.languages) {
                languages = c.languages;
            }

            let currencies = {};
            if (c.currencies) {
                currencies = c.currencies;
            }

            result[name] = {
                code: c.codes.alpha_2,
                flag: flag,
                continents: c.continents,
                population: population,
                areaKm2: area,
                neighbors: neighbors,
                languages: languages,
                currencies: currencies,
                timezones: timezones
            };
        } else {
            console.log("NO MATCH:", name);
        }
    }

    fs.writeFileSync("countryData.js", "const countryData = " + JSON.stringify(result, null, 2) + ";\n");
    console.log("Wrote countryData.js with", Object.keys(result).length, "countries");
}

main();

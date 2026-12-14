#!/usr/bin/env python3
"""Build authoritative geographic gazetteer and socioeconomic denominators for Where Science Looks.

Outputs written to ``data/atlas/geo_ref/``:
  - ``countries.json``: ~200 countries/territories with ISO2/ISO3, centroids, region/subregion,
    World Bank population (SP.POP.TOTL), GDP (NY.GDP.MKTP.CD), land area (AG.LND.TOTL.K2),
    and curated unambiguous aliases.
  - ``cities.json``: ~350 major global cities from GeoNames (cities15000) + curated urban-science
    hubs with exact lat/lon, ISO2 country code, population, capital flag, and aliases.
  - ``subnational_regions.json``: Major subnational regions (US states, Chinese provinces, European
    regions, Canadian provinces, Australian states, Indian/Brazilian states, mega-regions) mapped
    to parent ISO2 country codes for high-recall country attribution.
  - ``disambiguation_rules.json``: Precision-first false-positive stoplist, case-sensitivity rules,
    homonym disambiguation rules (e.g., Georgia GE vs US, Cambridge GB vs US, London GB vs CA),
    and geographic context cues.
  - ``metadata.json``: Provenance and build statistics.

Usage:
    python atlas_pipeline/geo_gazetteer.py [--force]
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import logging
import ssl
import time
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import certifi
import requests

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("geo_gazetteer")

REPO_ROOT = Path(__file__).resolve().parent.parent
GEO_REF_DIR = REPO_ROOT / "data" / "atlas" / "geo_ref"

WB_COUNTRIES_URL = "https://api.worldbank.org/v2/country?format=json&per_page=400"
GEONAMES_COUNTRY_INFO_URL = "https://download.geonames.org/export/dump/countryInfo.txt"
WB_INDICATOR_URL = (
    "https://api.worldbank.org/v2/country/all/indicator/{indicator}"
    "?format=json&per_page=20000&date=2018:2025"
)
GEONAMES_CITIES_URL = "https://download.geonames.org/export/dump/cities15000.zip"

CONTINENT_TO_REGION: dict[str, str] = {
    "EU": "Europe & Central Asia",
    "NA": "North America",
    "SA": "Latin America & Caribbean",
    "AS": "East Asia & Pacific",
    "AF": "Sub-Saharan Africa",
    "OC": "East Asia & Pacific",
    "AN": "Antarctica",
}

# Authoritative supplements for major territories omitted by World Bank API (e.g., Taiwan)
# or where World Bank lacks recent GDP/area figures.
SUPPLEMENTAL_DENOMINATORS: dict[str, dict[str, Any]] = {
    "TW": {
        "population": 23_420_000,
        "pop_year": 2023,
        "gdp_usd": 755_700_000_000.0,
        "gdp_year": 2023,
        "area_km2": 36_197.0,
        "area_year": 2023,
        "source_note": "IMF WEO / National Statistics ROC (2023)",
    },
    "PS": {
        "population": 5_165_775,
        "pop_year": 2023,
        "gdp_usd": 17_396_000_000.0,
        "gdp_year": 2023,
        "area_km2": 6_020.0,
        "area_year": 2023,
        "source_note": "World Bank / PCBS supplement (2023)",
    },
    "XK": {
        "population": 1_756_374,
        "pop_year": 2023,
        "gdp_usd": 10_438_000_000.0,
        "gdp_year": 2023,
        "area_km2": 10_887.0,
        "area_year": 2023,
        "source_note": "World Bank Kosovo supplement (2023)",
    },
}

# Clean canonical names and curated aliases for countries (excluding overly short/ambiguous codes).
COUNTRY_ALIAS_OVERRIDES: dict[str, list[str]] = {
    "US": [
        "United States",
        "United States of America",
        "U.S.",
        "U.S.A.",
        "USA",
        "the US",
        "US cities",
        "U.S. cities",
        "US counties",
        "U.S. counties",
        "US states",
        "U.S. states",
        "US metropolitan",
        "U.S. metropolitan",
        "American cities",
    ],
    "GB": [
        "United Kingdom",
        "UK",
        "U.K.",
        "Great Britain",
        "Britain",
        "England",
        "Scotland",
        "Wales",
        "Northern Ireland",
        "England and Wales",
        "British cities",
    ],
    "CN": [
        "China",
        "People's Republic of China",
        "PRC",
        "Mainland China",
        "Chinese cities",
    ],
    "KR": ["South Korea", "Republic of Korea", "Korea"],
    "KP": ["North Korea", "Democratic People's Republic of Korea", "DPRK"],
    "RU": ["Russia", "Russian Federation"],
    "NL": ["Netherlands", "The Netherlands", "Holland", "Dutch cities"],
    "DE": ["Germany", "Federal Republic of Germany", "German cities"],
    "FR": ["France", "French Republic", "French cities", "Metropolitan France"],
    "ES": ["Spain", "Kingdom of Spain", "Spanish cities"],
    "IT": ["Italy", "Italian Republic", "Italian cities"],
    "CH": ["Switzerland", "Swiss Confederation", "Swiss cities"],
    "CZ": ["Czechia", "Czech Republic"],
    "TR": ["Turkey", "Türkiye", "Turkiye"],
    "AE": ["United Arab Emirates", "UAE", "U.A.E."],
    "CD": [
        "Democratic Republic of the Congo",
        "DR Congo",
        "DRC",
        "Congo-Kinshasa",
    ],
    "CG": ["Republic of the Congo", "Congo-Brazzaville"],
    "CI": ["Côte d'Ivoire", "Cote d'Ivoire", "Ivory Coast"],
    "VN": ["Vietnam", "Viet Nam"],
    "IR": ["Iran", "Islamic Republic of Iran"],
    "SY": ["Syria", "Syrian Arab Republic"],
    "TZ": ["Tanzania", "United Republic of Tanzania"],
    "LA": ["Laos", "Lao PDR", "Lao People's Democratic Republic"],
    "MM": ["Myanmar", "Burma"],
    "MK": ["North Macedonia", "Macedonia"],
    "BA": ["Bosnia and Herzegovina", "Bosnia-Herzegovina", "Bosnia"],
    "SZ": ["Eswatini", "Swaziland"],
    "CV": ["Cabo Verde", "Cape Verde"],
    "TL": ["Timor-Leste", "East Timor"],
    "PS": ["Palestine", "Palestinian Territories", "West Bank", "Gaza Strip"],
    "TW": ["Taiwan", "Chinese Taipei"],
    "HK": ["Hong Kong", "Hong Kong SAR"],
    "MO": ["Macao", "Macau"],
    "PR": ["Puerto Rico"],
    "BO": ["Bolivia", "Plurinational State of Bolivia"],
    "VE": ["Venezuela", "Bolivarian Republic of Venezuela"],
    "MD": ["Moldova", "Republic of Moldova"],
    "BN": ["Brunei", "Brunei Darussalam"],
    "ZA": ["South Africa", "Republic of South Africa"],
    "NZ": ["New Zealand", "Aotearoa"],
    "BR": ["Brazil", "Brasil", "Brazilian cities"],
    "MX": ["Mexico", "México", "Mexican cities"],
    "IN": ["India", "Indian cities"],
    "JP": ["Japan", "Japanese cities"],
    "AU": ["Australia", "Australian cities"],
    "CA": ["Canada", "Canadian cities"],
    "PL": ["Poland", "Polish cities"],
    "SE": ["Sweden", "Swedish cities"],
    "NO": ["Norway", "Norwegian cities"],
    "DK": ["Denmark", "Danish cities"],
    "FI": ["Finland", "Finnish cities"],
    "AT": ["Austria", "Austrian cities"],
    "BE": ["Belgium", "Belgian cities"],
    "PT": ["Portugal", "Portuguese cities"],
    "IE": ["Ireland", "Republic of Ireland"],
    "GR": ["Greece", "Hellenic Republic"],
    "IL": ["Israel", "Israeli cities"],
    "SA": ["Saudi Arabia", "Kingdom of Saudi Arabia"],
    "EG": ["Egypt", "Arab Republic of Egypt"],
    "NG": ["Nigeria", "Nigerian cities"],
    "KE": ["Kenya", "Kenyan cities"],
    "ET": ["Ethiopia"],
    "CO": ["Colombia", "Colombian cities"],
    "CL": ["Chile", "Chilean cities"],
    "AR": ["Argentina", "Argentine cities"],
    "PE": ["Peru", "Perú"],
    "ID": ["Indonesia", "Indonesian cities"],
    "PH": ["Philippines", "The Philippines"],
    "TH": ["Thailand"],
    "MY": ["Malaysia"],
    "SG": ["Singapore"],
    "PK": ["Pakistan"],
    "BD": ["Bangladesh"],
    "UA": ["Ukraine"],
    "RO": ["Romania"],
    "HU": ["Hungary"],
    "SK": ["Slovakia", "Slovak Republic"],
    "SI": ["Slovenia"],
    "HR": ["Croatia"],
    "RS": ["Serbia"],
    "BG": ["Bulgaria"],
    "LT": ["Lithuania"],
    "LV": ["Latvia"],
    "EE": ["Estonia"],
    "IS": ["Iceland"],
    "LU": ["Luxembourg"],
    "CY": ["Cyprus"],
    "MT": ["Malta"],
    "GE": ["Georgia"],
    "AM": ["Armenia"],
    "AZ": ["Azerbaijan"],
    "KZ": ["Kazakhstan"],
    "UZ": ["Uzbekistan"],
    "MA": ["Morocco"],
    "TN": ["Tunisia"],
    "DZ": ["Algeria"],
    "GH": ["Ghana"],
    "SN": ["Senegal"],
    "UG": ["Uganda"],
    "RW": ["Rwanda"],
    "MZ": ["Mozambique"],
    "ZM": ["Zambia"],
    "ZW": ["Zimbabwe"],
    "BW": ["Botswana"],
    "NA": ["Namibia"],
    "CM": ["Cameroon"],
    "AO": ["Angola"],
    "EC": ["Ecuador"],
    "UY": ["Uruguay"],
    "PY": ["Paraguay"],
    "CR": ["Costa Rica"],
    "PA": ["Panama"],
    "GT": ["Guatemala"],
    "HN": ["Honduras"],
    "SV": ["El Salvador"],
    "NI": ["Nicaragua"],
    "DO": ["Dominican Republic"],
    "CU": ["Cuba"],
    "JM": ["Jamaica"],
    "TT": ["Trinidad and Tobago"],
    "HT": ["Haiti"],
    "LK": ["Sri Lanka"],
    "NP": ["Nepal"],
    "KH": ["Cambodia"],
    "MN": ["Mongolia"],
    "JO": ["Jordan"],
    "LB": ["Lebanon"],
    "IQ": ["Iraq"],
    "KW": ["Kuwait"],
    "QA": ["Qatar"],
    "BH": ["Bahrain"],
    "OM": ["Oman"],
    "YE": ["Yemen"],
    "AF": ["Afghanistan"],
    "SD": ["Sudan"],
    "SS": ["South Sudan"],
    "LY": ["Libya"],
    "SO": ["Somalia"],
    "ML": ["Mali"],
    "NE": ["Niger"],
    "TD": ["Chad"],
    "BF": ["Burkina Faso"],
    "BJ": ["Benin"],
    "TG": ["Togo"],
    "SL": ["Sierra Leone"],
    "LR": ["Liberia"],
    "GN": ["Guinea"],
    "MG": ["Madagascar"],
    "MW": ["Malawi"],
    "PG": ["Papua New Guinea"],
    "FJ": ["Fiji"],
    "BY": ["Belarus"],
    "AL": ["Albania"],
    "ME": ["Montenegro"],
    "XK": ["Kosovo"],
}

# Curated urban-science, mobility, and demography priority cities (guaranteed inclusion
# even if population < top-300 global threshold) with clean, high-precision aliases.
CURATED_CITY_SPECS: list[dict[str, Any]] = [
    # United States
    {"name": "New York City", "country": "US", "match_geoname": "New York City", "aliases": ["New York City", "New York", "NYC", "Manhattan", "Brooklyn", "Queens", "Bronx", "New York metropolitan"]},
    {"name": "Los Angeles", "country": "US", "match_geoname": "Los Angeles", "aliases": ["Los Angeles", "Greater Los Angeles", "LA County", "Los Angeles County"]},
    {"name": "Chicago", "country": "US", "match_geoname": "Chicago", "aliases": ["Chicago", "Chicagoland", "Greater Chicago"]},
    {"name": "Houston", "country": "US", "match_geoname": "Houston", "aliases": ["Houston", "Greater Houston"]},
    {"name": "San Francisco", "country": "US", "match_geoname": "San Francisco", "aliases": ["San Francisco", "San Francisco Bay Area", "Bay Area", "Silicon Valley"]},
    {"name": "Boston", "country": "US", "match_geoname": "Boston", "aliases": ["Boston", "Greater Boston", "Metro Boston"]},
    {"name": "Washington, D.C.", "country": "US", "match_geoname": "Washington", "aliases": ["Washington, D.C.", "Washington D.C.", "Washington DC", "Washington, DC", "District of Columbia"]},
    {"name": "Seattle", "country": "US", "match_geoname": "Seattle", "aliases": ["Seattle", "Puget Sound", "Greater Seattle"]},
    {"name": "Atlanta", "country": "US", "match_geoname": "Atlanta", "aliases": ["Atlanta", "Metro Atlanta", "Greater Atlanta"]},
    {"name": "Philadelphia", "country": "US", "match_geoname": "Philadelphia", "aliases": ["Philadelphia", "Greater Philadelphia"]},
    {"name": "Dallas", "country": "US", "match_geoname": "Dallas", "aliases": ["Dallas", "Dallas-Fort Worth", "Dallas–Fort Worth", "DFW"]},
    {"name": "Miami", "country": "US", "match_geoname": "Miami", "aliases": ["Miami", "Miami-Dade", "Greater Miami"]},
    {"name": "Phoenix", "country": "US", "match_geoname": "Phoenix", "aliases": ["Phoenix", "Phoenix metropolitan"]},
    {"name": "Detroit", "country": "US", "match_geoname": "Detroit", "aliases": ["Detroit", "Metro Detroit"]},
    {"name": "Minneapolis", "country": "US", "match_geoname": "Minneapolis", "aliases": ["Minneapolis", "Twin Cities", "Minneapolis-St. Paul", "Minneapolis–Saint Paul"]},
    {"name": "Denver", "country": "US", "match_geoname": "Denver", "aliases": ["Denver", "Denver metropolitan"]},
    {"name": "Austin", "country": "US", "match_geoname": "Austin", "aliases": ["Austin", "Austin metropolitan"]},
    {"name": "Portland", "country": "US", "match_geoname": "Portland", "aliases": ["Portland", "Portland metropolitan"]},
    {"name": "San Diego", "country": "US", "match_geoname": "San Diego", "aliases": ["San Diego", "San Diego County"]},
    {"name": "Pittsburgh", "country": "US", "match_geoname": "Pittsburgh", "aliases": ["Pittsburgh", "Greater Pittsburgh"]},
    {"name": "Baltimore", "country": "US", "match_geoname": "Baltimore", "aliases": ["Baltimore", "Baltimore metropolitan"]},
    {"name": "San Jose", "country": "US", "match_geoname": "San Jose", "aliases": ["San Jose"]},
    {"name": "New Orleans", "country": "US", "match_geoname": "New Orleans", "aliases": ["New Orleans", "Greater New Orleans"]},
    {"name": "Cleveland", "country": "US", "match_geoname": "Cleveland", "aliases": ["Cleveland", "Greater Cleveland"]},
    {"name": "St. Louis", "country": "US", "match_geoname": "St. Louis", "aliases": ["St. Louis", "Saint Louis"]},
    {"name": "Las Vegas", "country": "US", "match_geoname": "Las Vegas", "aliases": ["Las Vegas"]},
    {"name": "Salt Lake City", "country": "US", "match_geoname": "Salt Lake City", "aliases": ["Salt Lake City"]},
    {"name": "Columbus", "country": "US", "match_geoname": "Columbus", "aliases": ["Columbus"]},
    {"name": "Charlotte", "country": "US", "match_geoname": "Charlotte", "aliases": ["Charlotte"]},
    {"name": "Indianapolis", "country": "US", "match_geoname": "Indianapolis", "aliases": ["Indianapolis"]},
    {"name": "Nashville", "country": "US", "match_geoname": "Nashville", "aliases": ["Nashville"]},
    {"name": "San Antonio", "country": "US", "match_geoname": "San Antonio", "aliases": ["San Antonio"]},
    {"name": "Tampa", "country": "US", "match_geoname": "Tampa", "aliases": ["Tampa", "Tampa Bay"]},
    {"name": "Orlando", "country": "US", "match_geoname": "Orlando", "aliases": ["Orlando"]},
    {"name": "Sacramento", "country": "US", "match_geoname": "Sacramento", "aliases": ["Sacramento"]},
    {"name": "Cincinnati", "country": "US", "match_geoname": "Cincinnati", "aliases": ["Cincinnati"]},
    {"name": "Kansas City", "country": "US", "match_geoname": "Kansas City", "aliases": ["Kansas City"]},
    {"name": "Milwaukee", "country": "US", "match_geoname": "Milwaukee", "aliases": ["Milwaukee"]},
    {"name": "Raleigh", "country": "US", "match_geoname": "Raleigh", "aliases": ["Raleigh", "Raleigh-Durham"]},
    {"name": "Honolulu", "country": "US", "match_geoname": "Honolulu", "aliases": ["Honolulu"]},
    {"name": "Cambridge (MA)", "country": "US", "match_geoname": "Cambridge", "aliases": ["Cambridge, MA", "Cambridge, Massachusetts"]},
    # Canada
    {"name": "Toronto", "country": "CA", "match_geoname": "Toronto", "aliases": ["Toronto", "Greater Toronto Area", "Greater Toronto"]},
    {"name": "Montreal", "country": "CA", "match_geoname": "Montreal", "aliases": ["Montreal", "Montréal", "Greater Montreal"]},
    {"name": "Vancouver", "country": "CA", "match_geoname": "Vancouver", "aliases": ["Vancouver", "Metro Vancouver", "Greater Vancouver"]},
    {"name": "Ottawa", "country": "CA", "match_geoname": "Ottawa", "aliases": ["Ottawa", "Ottawa-Gatineau"]},
    {"name": "Calgary", "country": "CA", "match_geoname": "Calgary", "aliases": ["Calgary"]},
    {"name": "Edmonton", "country": "CA", "match_geoname": "Edmonton", "aliases": ["Edmonton"]},
    {"name": "Quebec City", "country": "CA", "match_geoname": "Quebec", "aliases": ["Quebec City", "Québec City"]},
    {"name": "Winnipeg", "country": "CA", "match_geoname": "Winnipeg", "aliases": ["Winnipeg"]},
    {"name": "Halifax", "country": "CA", "match_geoname": "Halifax", "aliases": ["Halifax"]},
    # UK & Ireland
    {"name": "London", "country": "GB", "match_geoname": "London", "aliases": ["London", "Greater London", "Inner London"]},
    {"name": "Manchester", "country": "GB", "match_geoname": "Manchester", "aliases": ["Manchester", "Greater Manchester"]},
    {"name": "Birmingham", "country": "GB", "match_geoname": "Birmingham", "aliases": ["Birmingham"]},
    {"name": "Liverpool", "country": "GB", "match_geoname": "Liverpool", "aliases": ["Liverpool", "Liverpool City Region"]},
    {"name": "Edinburgh", "country": "GB", "match_geoname": "Edinburgh", "aliases": ["Edinburgh"]},
    {"name": "Glasgow", "country": "GB", "match_geoname": "Glasgow", "aliases": ["Glasgow", "Greater Glasgow"]},
    {"name": "Bristol", "country": "GB", "match_geoname": "Bristol", "aliases": ["Bristol"]},
    {"name": "Leeds", "country": "GB", "match_geoname": "Leeds", "aliases": ["Leeds"]},
    {"name": "Sheffield", "country": "GB", "match_geoname": "Sheffield", "aliases": ["Sheffield"]},
    {"name": "Newcastle upon Tyne", "country": "GB", "match_geoname": "Newcastle upon Tyne", "aliases": ["Newcastle upon Tyne", "Newcastle-upon-Tyne"]},
    {"name": "Cardiff", "country": "GB", "match_geoname": "Cardiff", "aliases": ["Cardiff"]},
    {"name": "Belfast", "country": "GB", "match_geoname": "Belfast", "aliases": ["Belfast"]},
    {"name": "Oxford", "country": "GB", "match_geoname": "Oxford", "aliases": ["Oxford"]},
    {"name": "Cambridge", "country": "GB", "match_geoname": "Cambridge", "aliases": ["Cambridge"]},
    {"name": "Dublin", "country": "IE", "match_geoname": "Dublin", "aliases": ["Dublin", "Greater Dublin"]},
    # Western & Southern Europe
    {"name": "Paris", "country": "FR", "match_geoname": "Paris", "aliases": ["Paris", "Greater Paris", "Île-de-France", "Ile-de-France", "Grand Paris"]},
    {"name": "Lyon", "country": "FR", "match_geoname": "Lyon", "aliases": ["Lyon", "Greater Lyon"]},
    {"name": "Marseille", "country": "FR", "match_geoname": "Marseille", "aliases": ["Marseille", "Aix-Marseille"]},
    {"name": "Toulouse", "country": "FR", "match_geoname": "Toulouse", "aliases": ["Toulouse"]},
    {"name": "Bordeaux", "country": "FR", "match_geoname": "Bordeaux", "aliases": ["Bordeaux"]},
    {"name": "Lille", "country": "FR", "match_geoname": "Lille", "aliases": ["Lille"]},
    {"name": "Nantes", "country": "FR", "match_geoname": "Nantes", "aliases": ["Nantes"]},
    {"name": "Strasbourg", "country": "FR", "match_geoname": "Strasbourg", "aliases": ["Strasbourg"]},
    {"name": "Montpellier", "country": "FR", "match_geoname": "Montpellier", "aliases": ["Montpellier"]},
    {"name": "Madrid", "country": "ES", "match_geoname": "Madrid", "aliases": ["Madrid", "Greater Madrid", "Comunidad de Madrid"]},
    {"name": "Barcelona", "country": "ES", "match_geoname": "Barcelona", "aliases": ["Barcelona", "Greater Barcelona", "Barcelona metropolitan"]},
    {"name": "Valencia", "country": "ES", "match_geoname": "Valencia", "aliases": ["Valencia", "València"]},
    {"name": "Seville", "country": "ES", "match_geoname": "Seville", "aliases": ["Seville", "Sevilla"]},
    {"name": "Bilbao", "country": "ES", "match_geoname": "Bilbao", "aliases": ["Bilbao"]},
    {"name": "Malaga", "country": "ES", "match_geoname": "Málaga", "aliases": ["Malaga", "Málaga"]},
    {"name": "Zaragoza", "country": "ES", "match_geoname": "Zaragoza", "aliases": ["Zaragoza"]},
    {"name": "Palma", "country": "ES", "match_geoname": "Palma", "aliases": ["Palma de Mallorca", "Mallorca"]},
    {"name": "Lisbon", "country": "PT", "match_geoname": "Lisbon", "aliases": ["Lisbon", "Lisboa", "Lisbon metropolitan"]},
    {"name": "Porto", "country": "PT", "match_geoname": "Porto", "aliases": ["Porto", "Oporto"]},
    {"name": "Milan", "country": "IT", "match_geoname": "Milan", "aliases": ["Milan", "Milano", "Greater Milan"]},
    {"name": "Rome", "country": "IT", "match_geoname": "Rome", "aliases": ["Rome", "Roma"]},
    {"name": "Turin", "country": "IT", "match_geoname": "Turin", "aliases": ["Turin", "Torino"]},
    {"name": "Naples", "country": "IT", "match_geoname": "Naples", "aliases": ["Naples", "Napoli"]},
    {"name": "Bologna", "country": "IT", "match_geoname": "Bologna", "aliases": ["Bologna"]},
    {"name": "Florence", "country": "IT", "match_geoname": "Florence", "aliases": ["Florence", "Firenze"]},
    {"name": "Venice", "country": "IT", "match_geoname": "Venice", "aliases": ["Venice", "Venezia"]},
    {"name": "Genoa", "country": "IT", "match_geoname": "Genoa", "aliases": ["Genoa", "Genova"]},
    {"name": "Palermo", "country": "IT", "match_geoname": "Palermo", "aliases": ["Palermo"]},
    {"name": "Berlin", "country": "DE", "match_geoname": "Berlin", "aliases": ["Berlin", "Berlin-Brandenburg"]},
    {"name": "Munich", "country": "DE", "match_geoname": "Munich", "aliases": ["Munich", "München", "Muenchen"]},
    {"name": "Hamburg", "country": "DE", "match_geoname": "Hamburg", "aliases": ["Hamburg"]},
    {"name": "Frankfurt", "country": "DE", "match_geoname": "Frankfurt am Main", "aliases": ["Frankfurt", "Frankfurt am Main", "Frankfurt/Main"]},
    {"name": "Cologne", "country": "DE", "match_geoname": "Cologne", "aliases": ["Cologne", "Köln", "Koeln"]},
    {"name": "Stuttgart", "country": "DE", "match_geoname": "Stuttgart", "aliases": ["Stuttgart"]},
    {"name": "Düsseldorf", "country": "DE", "match_geoname": "Düsseldorf", "aliases": ["Düsseldorf", "Dusseldorf"]},
    {"name": "Leipzig", "country": "DE", "match_geoname": "Leipzig", "aliases": ["Leipzig"]},
    {"name": "Dresden", "country": "DE", "match_geoname": "Dresden", "aliases": ["Dresden"]},
    {"name": "Dortmund", "country": "DE", "match_geoname": "Dortmund", "aliases": ["Dortmund"]},
    {"name": "Heidelberg", "country": "DE", "match_geoname": "Heidelberg", "aliases": ["Heidelberg"]},
    {"name": "Rostock", "country": "DE", "match_geoname": "Rostock", "aliases": ["Rostock"]},
    {"name": "Amsterdam", "country": "NL", "match_geoname": "Amsterdam", "aliases": ["Amsterdam", "Greater Amsterdam", "Amsterdam metropolitan"]},
    {"name": "Rotterdam", "country": "NL", "match_geoname": "Rotterdam", "aliases": ["Rotterdam"]},
    {"name": "Utrecht", "country": "NL", "match_geoname": "Utrecht", "aliases": ["Utrecht"]},
    {"name": "The Hague", "country": "NL", "match_geoname": "The Hague", "aliases": ["The Hague", "Den Haag"]},
    {"name": "Eindhoven", "country": "NL", "match_geoname": "Eindhoven", "aliases": ["Eindhoven"]},
    {"name": "Delft", "country": "NL", "match_geoname": "Delft", "aliases": ["Delft"]},
    {"name": "Groningen", "country": "NL", "match_geoname": "Groningen", "aliases": ["Groningen"]},
    {"name": "Brussels", "country": "BE", "match_geoname": "Brussels", "aliases": ["Brussels", "Bruxelles", "Brussels-Capital"]},
    {"name": "Antwerp", "country": "BE", "match_geoname": "Antwerp", "aliases": ["Antwerp", "Antwerpen"]},
    {"name": "Ghent", "country": "BE", "match_geoname": "Ghent", "aliases": ["Ghent", "Gent"]},
    {"name": "Leuven", "country": "BE", "match_geoname": "Leuven", "aliases": ["Leuven"]},
    {"name": "Zurich", "country": "CH", "match_geoname": "Zurich", "aliases": ["Zurich", "Zürich", "Zuerich"]},
    {"name": "Geneva", "country": "CH", "match_geoname": "Genève", "aliases": ["Geneva", "Genève"]},
    {"name": "Basel", "country": "CH", "match_geoname": "Basel", "aliases": ["Basel"]},
    {"name": "Lausanne", "country": "CH", "match_geoname": "Lausanne", "aliases": ["Lausanne"]},
    {"name": "Bern", "country": "CH", "match_geoname": "Bern", "aliases": ["Bern", "Berne"]},
    {"name": "Vienna", "country": "AT", "match_geoname": "Vienna", "aliases": ["Vienna", "Wien"]},
    {"name": "Graz", "country": "AT", "match_geoname": "Graz", "aliases": ["Graz"]},
    {"name": "Salzburg", "country": "AT", "match_geoname": "Salzburg", "aliases": ["Salzburg"]},
    # Northern & Eastern Europe
    {"name": "Stockholm", "country": "SE", "match_geoname": "Stockholm", "aliases": ["Stockholm", "Greater Stockholm"]},
    {"name": "Gothenburg", "country": "SE", "match_geoname": "Gothenburg", "aliases": ["Gothenburg", "Göteborg"]},
    {"name": "Malmö", "country": "SE", "match_geoname": "Malmö", "aliases": ["Malmö", "Malmo"]},
    {"name": "Uppsala", "country": "SE", "match_geoname": "Uppsala", "aliases": ["Uppsala"]},
    {"name": "Copenhagen", "country": "DK", "match_geoname": "Copenhagen", "aliases": ["Copenhagen", "København", "Greater Copenhagen"]},
    {"name": "Aarhus", "country": "DK", "match_geoname": "Aarhus", "aliases": ["Aarhus"]},
    {"name": "Oslo", "country": "NO", "match_geoname": "Oslo", "aliases": ["Oslo", "Greater Oslo"]},
    {"name": "Bergen", "country": "NO", "match_geoname": "Bergen", "aliases": ["Bergen"]},
    {"name": "Trondheim", "country": "NO", "match_geoname": "Trondheim", "aliases": ["Trondheim"]},
    {"name": "Helsinki", "country": "FI", "match_geoname": "Helsinki", "aliases": ["Helsinki", "Helsinki metropolitan", "Greater Helsinki"]},
    {"name": "Tampere", "country": "FI", "match_geoname": "Tampere", "aliases": ["Tampere"]},
    {"name": "Reykjavik", "country": "IS", "match_geoname": "Reykjavík", "aliases": ["Reykjavik", "Reykjavík"]},
    {"name": "Warsaw", "country": "PL", "match_geoname": "Warsaw", "aliases": ["Warsaw", "Warszawa"]},
    {"name": "Krakow", "country": "PL", "match_geoname": "Kraków", "aliases": ["Krakow", "Kraków", "Cracow"]},
    {"name": "Wroclaw", "country": "PL", "match_geoname": "Wrocław", "aliases": ["Wroclaw", "Wrocław"]},
    {"name": "Gdansk", "country": "PL", "match_geoname": "Gdańsk", "aliases": ["Gdansk", "Gdańsk"]},
    {"name": "Poznan", "country": "PL", "match_geoname": "Poznań", "aliases": ["Poznan", "Poznań"]},
    {"name": "Prague", "country": "CZ", "match_geoname": "Prague", "aliases": ["Prague", "Praha"]},
    {"name": "Brno", "country": "CZ", "match_geoname": "Brno", "aliases": ["Brno"]},
    {"name": "Budapest", "country": "HU", "match_geoname": "Budapest", "aliases": ["Budapest"]},
    {"name": "Bucharest", "country": "RO", "match_geoname": "Bucharest", "aliases": ["Bucharest", "București"]},
    {"name": "Sofia", "country": "BG", "match_geoname": "Sofia", "aliases": ["Sofia"]},
    {"name": "Athens", "country": "GR", "match_geoname": "Athens", "aliases": ["Athens", "Greater Athens"]},
    {"name": "Thessaloniki", "country": "GR", "match_geoname": "Thessaloniki", "aliases": ["Thessaloniki"]},
    {"name": "Bratislava", "country": "SK", "match_geoname": "Bratislava", "aliases": ["Bratislava"]},
    {"name": "Ljubljana", "country": "SI", "match_geoname": "Ljubljana", "aliases": ["Ljubljana"]},
    {"name": "Zagreb", "country": "HR", "match_geoname": "Zagreb", "aliases": ["Zagreb"]},
    {"name": "Belgrade", "country": "RS", "match_geoname": "Belgrade", "aliases": ["Belgrade", "Beograd"]},
    {"name": "Tallinn", "country": "EE", "match_geoname": "Tallinn", "aliases": ["Tallinn"]},
    {"name": "Riga", "country": "LV", "match_geoname": "Riga", "aliases": ["Riga"]},
    {"name": "Vilnius", "country": "LT", "match_geoname": "Vilnius", "aliases": ["Vilnius"]},
    {"name": "Kyiv", "country": "UA", "match_geoname": "Kyiv", "aliases": ["Kyiv", "Kiev"]},
    {"name": "Moscow", "country": "RU", "match_geoname": "Moscow", "aliases": ["Moscow", "Moskva"]},
    {"name": "Saint Petersburg", "country": "RU", "match_geoname": "Saint Petersburg", "aliases": ["Saint Petersburg", "St. Petersburg", "St Petersburg"]},
    {"name": "Istanbul", "country": "TR", "match_geoname": "Istanbul", "aliases": ["Istanbul", "İstanbul"]},
    {"name": "Ankara", "country": "TR", "match_geoname": "Ankara", "aliases": ["Ankara"]},
    {"name": "Izmir", "country": "TR", "match_geoname": "İzmir", "aliases": ["Izmir", "İzmir"]},
    # East & Southeast Asia
    {"name": "Beijing", "country": "CN", "match_geoname": "Beijing", "aliases": ["Beijing", "Peking"]},
    {"name": "Shanghai", "country": "CN", "match_geoname": "Shanghai", "aliases": ["Shanghai"]},
    {"name": "Shenzhen", "country": "CN", "match_geoname": "Shenzhen", "aliases": ["Shenzhen"]},
    {"name": "Guangzhou", "country": "CN", "match_geoname": "Guangzhou", "aliases": ["Guangzhou"]},
    {"name": "Chengdu", "country": "CN", "match_geoname": "Chengdu", "aliases": ["Chengdu"]},
    {"name": "Wuhan", "country": "CN", "match_geoname": "Wuhan", "aliases": ["Wuhan"]},
    {"name": "Nanjing", "country": "CN", "match_geoname": "Nanjing", "aliases": ["Nanjing"]},
    {"name": "Hangzhou", "country": "CN", "match_geoname": "Hangzhou", "aliases": ["Hangzhou"]},
    {"name": "Tianjin", "country": "CN", "match_geoname": "Tianjin", "aliases": ["Tianjin"]},
    {"name": "Chongqing", "country": "CN", "match_geoname": "Chongqing", "aliases": ["Chongqing"]},
    {"name": "Xi'an", "country": "CN", "match_geoname": "Xi'an", "aliases": ["Xi'an", "Xian"]},
    {"name": "Suzhou", "country": "CN", "match_geoname": "Suzhou", "aliases": ["Suzhou"]},
    {"name": "Xiamen", "country": "CN", "match_geoname": "Xiamen", "aliases": ["Xiamen"]},
    {"name": "Changsha", "country": "CN", "match_geoname": "Changsha", "aliases": ["Changsha"]},
    {"name": "Zhengzhou", "country": "CN", "match_geoname": "Zhengzhou", "aliases": ["Zhengzhou"]},
    {"name": "Qingdao", "country": "CN", "match_geoname": "Qingdao", "aliases": ["Qingdao"]},
    {"name": "Dalian", "country": "CN", "match_geoname": "Dalian", "aliases": ["Dalian"]},
    {"name": "Shenyang", "country": "CN", "match_geoname": "Shenyang", "aliases": ["Shenyang"]},
    {"name": "Harbin", "country": "CN", "match_geoname": "Harbin", "aliases": ["Harbin"]},
    {"name": "Jinan", "country": "CN", "match_geoname": "Jinan", "aliases": ["Jinan"]},
    {"name": "Kunming", "country": "CN", "match_geoname": "Kunming", "aliases": ["Kunming"]},
    {"name": "Hefei", "country": "CN", "match_geoname": "Hefei", "aliases": ["Hefei"]},
    {"name": "Fuzhou", "country": "CN", "match_geoname": "Fuzhou", "aliases": ["Fuzhou"]},
    {"name": "Ningbo", "country": "CN", "match_geoname": "Ningbo", "aliases": ["Ningbo"]},
    {"name": "Hong Kong", "country": "HK", "match_geoname": "Hong Kong", "aliases": ["Hong Kong"]},
    {"name": "Taipei", "country": "TW", "match_geoname": "Taipei", "aliases": ["Taipei", "Greater Taipei", "New Taipei"]},
    {"name": "Tokyo", "country": "JP", "match_geoname": "Tokyo", "aliases": ["Tokyo", "Greater Tokyo", "Tokyo metropolitan"]},
    {"name": "Osaka", "country": "JP", "match_geoname": "Osaka", "aliases": ["Osaka", "Osaka-Kobe-Kyoto", "Keihanshin"]},
    {"name": "Kyoto", "country": "JP", "match_geoname": "Kyoto", "aliases": ["Kyoto"]},
    {"name": "Yokohama", "country": "JP", "match_geoname": "Yokohama", "aliases": ["Yokohama"]},
    {"name": "Nagoya", "country": "JP", "match_geoname": "Nagoya", "aliases": ["Nagoya"]},
    {"name": "Sapporo", "country": "JP", "match_geoname": "Sapporo", "aliases": ["Sapporo"]},
    {"name": "Fukuoka", "country": "JP", "match_geoname": "Fukuoka", "aliases": ["Fukuoka"]},
    {"name": "Seoul", "country": "KR", "match_geoname": "Seoul", "aliases": ["Seoul", "Seoul Metropolitan Area", "Greater Seoul"]},
    {"name": "Busan", "country": "KR", "match_geoname": "Busan", "aliases": ["Busan", "Pusan"]},
    {"name": "Incheon", "country": "KR", "match_geoname": "Incheon", "aliases": ["Incheon"]},
    {"name": "Singapore", "country": "SG", "match_geoname": "Singapore", "aliases": ["Singapore"]},
    {"name": "Bangkok", "country": "TH", "match_geoname": "Bangkok", "aliases": ["Bangkok", "Bangkok Metropolitan"]},
    {"name": "Jakarta", "country": "ID", "match_geoname": "Jakarta", "aliases": ["Jakarta", "Greater Jakarta", "Jabodetabek"]},
    {"name": "Surabaya", "country": "ID", "match_geoname": "Surabaya", "aliases": ["Surabaya"]},
    {"name": "Bandung", "country": "ID", "match_geoname": "Bandung", "aliases": ["Bandung"]},
    {"name": "Manila", "country": "PH", "match_geoname": "Manila", "aliases": ["Manila", "Metro Manila"]},
    {"name": "Ho Chi Minh City", "country": "VN", "match_geoname": "Ho Chi Minh City", "aliases": ["Ho Chi Minh City", "Saigon", "HCMC"]},
    {"name": "Hanoi", "country": "VN", "match_geoname": "Hanoi", "aliases": ["Hanoi", "Ha Noi"]},
    {"name": "Kuala Lumpur", "country": "MY", "match_geoname": "Kuala Lumpur", "aliases": ["Kuala Lumpur", "Greater Kuala Lumpur", "Klang Valley"]},
    {"name": "Phnom Penh", "country": "KH", "match_geoname": "Phnom Penh", "aliases": ["Phnom Penh"]},
    {"name": "Yangon", "country": "MM", "match_geoname": "Yangon", "aliases": ["Yangon", "Rangoon"]},
    # South Asia
    {"name": "Mumbai", "country": "IN", "match_geoname": "Mumbai", "aliases": ["Mumbai", "Bombay", "Greater Mumbai"]},
    {"name": "Delhi", "country": "IN", "match_geoname": "Delhi", "aliases": ["Delhi", "New Delhi", "Delhi NCR", "National Capital Region of India"]},
    {"name": "Bengaluru", "country": "IN", "match_geoname": "Bengaluru", "aliases": ["Bengaluru", "Bangalore"]},
    {"name": "Hyderabad", "country": "IN", "match_geoname": "Hyderabad", "aliases": ["Hyderabad"]},
    {"name": "Chennai", "country": "IN", "match_geoname": "Chennai", "aliases": ["Chennai", "Madras"]},
    {"name": "Kolkata", "country": "IN", "match_geoname": "Kolkata", "aliases": ["Kolkata", "Calcutta"]},
    {"name": "Pune", "country": "IN", "match_geoname": "Pune", "aliases": ["Pune"]},
    {"name": "Ahmedabad", "country": "IN", "match_geoname": "Ahmedabad", "aliases": ["Ahmedabad"]},
    {"name": "Jaipur", "country": "IN", "match_geoname": "Jaipur", "aliases": ["Jaipur"]},
    {"name": "Dhaka", "country": "BD", "match_geoname": "Dhaka", "aliases": ["Dhaka", "Greater Dhaka"]},
    {"name": "Karachi", "country": "PK", "match_geoname": "Karachi", "aliases": ["Karachi"]},
    {"name": "Lahore", "country": "PK", "match_geoname": "Lahore", "aliases": ["Lahore"]},
    {"name": "Islamabad", "country": "PK", "match_geoname": "Islamabad", "aliases": ["Islamabad"]},
    {"name": "Colombo", "country": "LK", "match_geoname": "Colombo", "aliases": ["Colombo"]},
    {"name": "Kathmandu", "country": "NP", "match_geoname": "Kathmandu", "aliases": ["Kathmandu", "Kathmandu Valley"]},
    # Middle East & North Africa
    {"name": "Cairo", "country": "EG", "match_geoname": "Cairo", "aliases": ["Cairo", "Greater Cairo"]},
    {"name": "Alexandria", "country": "EG", "match_geoname": "Alexandria", "aliases": ["Alexandria"]},
    {"name": "Tel Aviv", "country": "IL", "match_geoname": "Tel Aviv", "aliases": ["Tel Aviv", "Tel-Aviv", "Tel Aviv-Yafo"]},
    {"name": "Jerusalem", "country": "IL", "match_geoname": "Jerusalem", "aliases": ["Jerusalem"]},
    {"name": "Dubai", "country": "AE", "match_geoname": "Dubai", "aliases": ["Dubai"]},
    {"name": "Abu Dhabi", "country": "AE", "match_geoname": "Abu Dhabi", "aliases": ["Abu Dhabi"]},
    {"name": "Riyadh", "country": "SA", "match_geoname": "Riyadh", "aliases": ["Riyadh"]},
    {"name": "Jeddah", "country": "SA", "match_geoname": "Jeddah", "aliases": ["Jeddah"]},
    {"name": "Doha", "country": "QA", "match_geoname": "Doha", "aliases": ["Doha"]},
    {"name": "Tehran", "country": "IR", "match_geoname": "Tehran", "aliases": ["Tehran"]},
    {"name": "Baghdad", "country": "IQ", "match_geoname": "Baghdad", "aliases": ["Baghdad"]},
    {"name": "Amman", "country": "JO", "match_geoname": "Amman", "aliases": ["Amman"]},
    {"name": "Beirut", "country": "LB", "match_geoname": "Beirut", "aliases": ["Beirut"]},
    {"name": "Casablanca", "country": "MA", "match_geoname": "Casablanca", "aliases": ["Casablanca"]},
    {"name": "Rabat", "country": "MA", "match_geoname": "Rabat", "aliases": ["Rabat"]},
    {"name": "Tunis", "country": "TN", "match_geoname": "Tunis", "aliases": ["Tunis"]},
    {"name": "Algiers", "country": "DZ", "match_geoname": "Algiers", "aliases": ["Algiers"]},
    # Sub-Saharan Africa
    {"name": "Lagos", "country": "NG", "match_geoname": "Lagos", "aliases": ["Lagos", "Lagos Metropolitan"]},
    {"name": "Abuja", "country": "NG", "match_geoname": "Abuja", "aliases": ["Abuja"]},
    {"name": "Kano", "country": "NG", "match_geoname": "Kano", "aliases": ["Kano"]},
    {"name": "Nairobi", "country": "KE", "match_geoname": "Nairobi", "aliases": ["Nairobi", "Nairobi Metropolitan"]},
    {"name": "Mombasa", "country": "KE", "match_geoname": "Mombasa", "aliases": ["Mombasa"]},
    {"name": "Johannesburg", "country": "ZA", "match_geoname": "Johannesburg", "aliases": ["Johannesburg", "Gauteng"]},
    {"name": "Cape Town", "country": "ZA", "match_geoname": "Cape Town", "aliases": ["Cape Town"]},
    {"name": "Durban", "country": "ZA", "match_geoname": "Durban", "aliases": ["Durban", "eThekwini"]},
    {"name": "Pretoria", "country": "ZA", "match_geoname": "Pretoria", "aliases": ["Pretoria", "Tshwane"]},
    {"name": "Accra", "country": "GH", "match_geoname": "Accra", "aliases": ["Accra", "Greater Accra"]},
    {"name": "Kumasi", "country": "GH", "match_geoname": "Kumasi", "aliases": ["Kumasi"]},
    {"name": "Addis Ababa", "country": "ET", "match_geoname": "Addis Ababa", "aliases": ["Addis Ababa"]},
    {"name": "Dar es Salaam", "country": "TZ", "match_geoname": "Dar es Salaam", "aliases": ["Dar es Salaam"]},
    {"name": "Kampala", "country": "UG", "match_geoname": "Kampala", "aliases": ["Kampala"]},
    {"name": "Kigali", "country": "RW", "match_geoname": "Kigali", "aliases": ["Kigali"]},
    {"name": "Dakar", "country": "SN", "match_geoname": "Dakar", "aliases": ["Dakar"]},
    {"name": "Abidjan", "country": "CI", "match_geoname": "Abidjan", "aliases": ["Abidjan"]},
    {"name": "Kinshasa", "country": "CD", "match_geoname": "Kinshasa", "aliases": ["Kinshasa"]},
    {"name": "Luanda", "country": "AO", "match_geoname": "Luanda", "aliases": ["Luanda"]},
    {"name": "Maputo", "country": "MZ", "match_geoname": "Maputo", "aliases": ["Maputo"]},
    {"name": "Lusaka", "country": "ZM", "match_geoname": "Lusaka", "aliases": ["Lusaka"]},
    {"name": "Harare", "country": "ZW", "match_geoname": "Harare", "aliases": ["Harare"]},
    {"name": "Khartoum", "country": "SD", "match_geoname": "Khartoum", "aliases": ["Khartoum"]},
    {"name": "Yaoundé", "country": "CM", "match_geoname": "Yaoundé", "aliases": ["Yaoundé", "Yaounde"]},
    {"name": "Douala", "country": "CM", "match_geoname": "Douala", "aliases": ["Douala"]},
    {"name": "Bamako", "country": "ML", "match_geoname": "Bamako", "aliases": ["Bamako"]},
    {"name": "Antananarivo", "country": "MG", "match_geoname": "Antananarivo", "aliases": ["Antananarivo"]},
    # Latin America & Caribbean
    {"name": "Mexico City", "country": "MX", "match_geoname": "Mexico City", "aliases": ["Mexico City", "Ciudad de México", "Ciudad de Mexico", "CDMX"]},
    {"name": "Guadalajara", "country": "MX", "match_geoname": "Guadalajara", "aliases": ["Guadalajara"]},
    {"name": "Monterrey", "country": "MX", "match_geoname": "Monterrey", "aliases": ["Monterrey"]},
    {"name": "Tijuana", "country": "MX", "match_geoname": "Tijuana", "aliases": ["Tijuana"]},
    {"name": "São Paulo", "country": "BR", "match_geoname": "São Paulo", "aliases": ["São Paulo", "Sao Paulo", "Greater São Paulo", "Greater Sao Paulo"]},
    {"name": "Rio de Janeiro", "country": "BR", "match_geoname": "Rio de Janeiro", "aliases": ["Rio de Janeiro"]},
    {"name": "Belo Horizonte", "country": "BR", "match_geoname": "Belo Horizonte", "aliases": ["Belo Horizonte"]},
    {"name": "Brasília", "country": "BR", "match_geoname": "Brasília", "aliases": ["Brasília", "Brasilia"]},
    {"name": "Curitiba", "country": "BR", "match_geoname": "Curitiba", "aliases": ["Curitiba"]},
    {"name": "Porto Alegre", "country": "BR", "match_geoname": "Porto Alegre", "aliases": ["Porto Alegre"]},
    {"name": "Recife", "country": "BR", "match_geoname": "Recife", "aliases": ["Recife"]},
    {"name": "Salvador", "country": "BR", "match_geoname": "Salvador", "aliases": ["Salvador da Bahia", "Salvador, Brazil"]},
    {"name": "Fortaleza", "country": "BR", "match_geoname": "Fortaleza", "aliases": ["Fortaleza"]},
    {"name": "Manaus", "country": "BR", "match_geoname": "Manaus", "aliases": ["Manaus"]},
    {"name": "Bogotá", "country": "CO", "match_geoname": "Bogotá", "aliases": ["Bogotá", "Bogota"]},
    {"name": "Medellín", "country": "CO", "match_geoname": "Medellín", "aliases": ["Medellín", "Medellin"]},
    {"name": "Cali", "country": "CO", "match_geoname": "Cali", "aliases": ["Cali"]},
    {"name": "Barranquilla", "country": "CO", "match_geoname": "Barranquilla", "aliases": ["Barranquilla"]},
    {"name": "Santiago", "country": "CL", "match_geoname": "Santiago", "aliases": ["Santiago", "Santiago de Chile", "Greater Santiago"]},
    {"name": "Valparaíso", "country": "CL", "match_geoname": "Valparaíso", "aliases": ["Valparaíso", "Valparaiso"]},
    {"name": "Buenos Aires", "country": "AR", "match_geoname": "Buenos Aires", "aliases": ["Buenos Aires", "Greater Buenos Aires", "AMBA"]},
    {"name": "Córdoba", "country": "AR", "match_geoname": "Córdoba", "aliases": ["Córdoba", "Cordoba"]},
    {"name": "Rosario", "country": "AR", "match_geoname": "Rosario", "aliases": ["Rosario"]},
    {"name": "Lima", "country": "PE", "match_geoname": "Lima", "aliases": ["Lima", "Metropolitan Lima"]},
    {"name": "Quito", "country": "EC", "match_geoname": "Quito", "aliases": ["Quito"]},
    {"name": "Guayaquil", "country": "EC", "match_geoname": "Guayaquil", "aliases": ["Guayaquil"]},
    {"name": "Montevideo", "country": "UY", "match_geoname": "Montevideo", "aliases": ["Montevideo"]},
    {"name": "Caracas", "country": "VE", "match_geoname": "Caracas", "aliases": ["Caracas"]},
    {"name": "La Paz", "country": "BO", "match_geoname": "La Paz", "aliases": ["La Paz"]},
    {"name": "Asunción", "country": "PY", "match_geoname": "Asunción", "aliases": ["Asunción", "Asuncion"]},
    {"name": "Panama City", "country": "PA", "match_geoname": "Panamá", "aliases": ["Panama City"]},
    {"name": "San José (CR)", "country": "CR", "match_geoname": "San José", "aliases": ["San José, Costa Rica", "San Jose, Costa Rica"]},
    {"name": "Havana", "country": "CU", "match_geoname": "Havana", "aliases": ["Havana", "La Habana"]},
    {"name": "Santo Domingo", "country": "DO", "match_geoname": "Santo Domingo", "aliases": ["Santo Domingo"]},
    {"name": "Guatemala City", "country": "GT", "match_geoname": "Guatemala City", "aliases": ["Guatemala City"]},
    {"name": "San Juan", "country": "PR", "match_geoname": "San Juan", "aliases": ["San Juan"]},
    # Oceania
    {"name": "Sydney", "country": "AU", "match_geoname": "Sydney", "aliases": ["Sydney", "Greater Sydney"]},
    {"name": "Melbourne", "country": "AU", "match_geoname": "Melbourne", "aliases": ["Melbourne", "Greater Melbourne"]},
    {"name": "Brisbane", "country": "AU", "match_geoname": "Brisbane", "aliases": ["Brisbane", "South East Queensland"]},
    {"name": "Perth", "country": "AU", "match_geoname": "Perth", "aliases": ["Perth"]},
    {"name": "Adelaide", "country": "AU", "match_geoname": "Adelaide", "aliases": ["Adelaide"]},
    {"name": "Canberra", "country": "AU", "match_geoname": "Canberra", "aliases": ["Canberra"]},
    {"name": "Auckland", "country": "NZ", "match_geoname": "Auckland", "aliases": ["Auckland"]},
    {"name": "Wellington", "country": "NZ", "match_geoname": "Wellington", "aliases": ["Wellington"]},
    {"name": "Christchurch", "country": "NZ", "match_geoname": "Christchurch", "aliases": ["Christchurch"]},
]

# Major subnational regions mapped to parent country ISO2 (for country-level recall without
# confusing provinces/states with cities).
SUBNATIONAL_REGIONS: dict[str, list[str]] = {
    "US": [
        "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
        "Connecticut", "Delaware", "Florida", "Hawaii", "Idaho", "Illinois",
        "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland",
        "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri",
        "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
        "New Mexico", "New York State", "North Carolina", "North Dakota", "Ohio",
        "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
        "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia",
        "Washington State", "West Virginia", "Wisconsin", "Wyoming",
        "Appalachia", "Midwest", "New England", "Rust Belt", "Sun Belt",
    ],
    "CN": [
        "Guangdong", "Zhejiang", "Jiangsu", "Shandong", "Sichuan", "Henan",
        "Hubei", "Hunan", "Fujian", "Anhui", "Hebei", "Shaanxi", "Liaoning",
        "Jiangxi", "Yunnan", "Guangxi", "Shanxi", "Guizhou", "Heilongjiang",
        "Jilin", "Gansu", "Xinjiang", "Inner Mongolia", "Hainan", "Qinghai",
        "Ningxia", "Tibet", "Pearl River Delta", "Yangtze River Delta",
        "Greater Bay Area", "Beijing-Tianjin-Hebei", "Jing-Jin-Ji",
    ],
    "ES": [
        "Catalonia", "Catalunya", "Andalusia", "Andalucía", "Basque Country",
        "Galicia", "Aragon", "Asturias", "Navarre", "Canary Islands",
        "Balearic Islands", "Castile", "Extremadura", "Murcia", "Valencian Community",
    ],
    "IT": [
        "Lombardy", "Lombardia", "Piedmont", "Piemonte", "Veneto", "Tuscany",
        "Toscana", "Emilia-Romagna", "Lazio", "Campania", "Sicily", "Sicilia",
        "Sardinia", "Sardegna", "Apulia", "Puglia", "Calabria", "Liguria",
        "Mezzogiorno",
    ],
    "DE": [
        "Bavaria", "Bayern", "Baden-Württemberg", "North Rhine-Westphalia",
        "Hesse", "Saxony", "Lower Saxony", "Brandenburg", "Schleswig-Holstein",
        "Rhineland-Palatinate", "Thuringia", "Ruhr", "Ruhr Area", "East Germany",
        "West Germany",
    ],
    "FR": [
        "Provence", "Occitanie", "Nouvelle-Aquitaine", "Auvergne-Rhône-Alpes",
        "Brittany", "Normandy", "Alsace", "Corsica", "Grand Est",
        "Hauts-de-France", "Pays de la Loire",
    ],
    "GB": [
        "Yorkshire", "Lancashire", "Cornwall", "Midlands", "West Midlands",
        "East Midlands", "Merseyside", "Tyne and Wear", "Greater London Authority",
    ],
    "CA": [
        "Ontario", "Quebec", "Québec", "British Columbia", "Alberta", "Manitoba",
        "Saskatchewan", "Nova Scotia", "New Brunswick", "Newfoundland",
    ],
    "AU": [
        "New South Wales", "Queensland", "Western Australia", "South Australia",
        "Tasmania", "Northern Territory", "Victoria, Australia",
    ],
    "NL": ["Randstad", "North Holland", "South Holland", "Brabant", "Friesland"],
    "BE": ["Flanders", "Wallonia"],
    "BR": [
        "Minas Gerais", "Bahia", "Paraná", "Rio Grande do Sul", "Pernambuco",
        "Ceará", "Amazonas", "Brazilian Amazon",
    ],
    "IN": [
        "Maharashtra", "Uttar Pradesh", "Tamil Nadu", "Karnataka", "Gujarat",
        "West Bengal", "Rajasthan", "Kerala", "Telangana", "Andhra Pradesh",
        "Madhya Pradesh", "Bihar", "Punjab", "Haryana", "Odisha", "Assam",
    ],
    "JP": ["Kanto", "Kansai", "Hokkaido", "Kyushu", "Tohoku", "Okinawa"],
    "MX": ["Jalisco", "Nuevo León", "Yucatán", "Oaxaca", "Chiapas", "Baja California", "Veracruz"],
    "ZA": ["Western Cape", "KwaZulu-Natal", "Eastern Cape", "Limpopo"],
    "PL": ["Silesia", "Mazovia", "Lesser Poland", "Greater Poland", "Pomerania"],
    "SE": ["Skåne", "Scania", "Västra Götaland"],
}


def build_disambiguation_rules() -> dict[str, Any]:
    """Return comprehensive, precision-first false-positive stoplist and disambiguation rules."""
    return {
        "version": "1.0.0",
        "description": (
            "Precision-first geoparsing stoplist and context disambiguation rules "
            "tailored to Spatial Data Science, Urban Science, Demography & Human Mobility."
        ),
        # Multi-word phrases that MUST be masked out BEFORE entity matching
        # (case-insensitive matching for idioms/methods/presses/treaties/universities).
        "masked_phrases": [
            # Statistical / mathematical / scientific methods & eponymous concepts
            "Monte Carlo",
            "Markov chain",
            "Markov model",
            "Markov random",
            "Markov process",
            "Gaussian process",
            "Gaussian mixture",
            "Gaussian kernel",
            "Jordan matrix",
            "Jordan normal",
            "Jordan canonical",
            "Jordan lemma",
            "Jordan curve",
            "Jordan block",
            "Jordan form",
            "Jordan algebra",
            "Manhattan distance",
            "Manhattan metric",
            "Manhattan norm",
            "Manhattan plot",
            "Manhattan length",
            "Boston housing dataset",
            "Boston housing data",
            "London dispersion",
            "London force",
            "London equation",
            "Copenhagen interpretation",
            "Stockholm syndrome",
            "Florence Nightingale",
            "Shannon entropy",
            "Shannon index",
            "Shannon-Wiener",
            "Shannon diversity",
            "Gibbs sampling",
            "Gibbs sampler",
            "Bayes theorem",
            "Bayesian",
            "Poisson",
            "Laplacian",
            "Euclidean",
            "Riemannian",
            "Hilbert space",
            "Boltzmann",
            "Hamiltonian",
            "Fermi",
            "Dirichlet",
            "Weibull",
            "Gompertz",
            "Moran's I",
            "Getis-Ord",
            "Anselin",
            "Tobler",
            "Zipf",
            "Gibrat",
            "Christaller",
            "Von Thünen",
            "Von Thunen",
            "Alonso-Muth-Mills",
            "Schelling",
            "Gini",
            "Atkinson",
            "Theil",
            "Moran",
            # Treaties, conventions, agreements, standards, style guides
            "Paris Agreement",
            "Paris Accord",
            "Paris climate",
            "Kyoto Protocol",
            "Montreal Protocol",
            "Declaration of Helsinki",
            "Helsinki Declaration",
            "Vienna Convention",
            "Geneva Convention",
            "Basel Committee",
            "Basel Accord",
            "Basel II",
            "Basel III",
            "Bologna Process",
            "Lisbon Treaty",
            "Treaty of Lisbon",
            "Maastricht Treaty",
            "Treaty of Rome",
            "Schengen Area",
            "Washington Consensus",
            "Chicago School",
            "Chicago Manual",
            "Chicago Style",
            "Oxford Handbook",
            "Cambridge Handbook",
            "Oxford English Dictionary",
            "Oxford University Press",
            "Cambridge University Press",
            "Chicago University Press",
            "University of Chicago Press",
            "Princeton University Press",
            "Stanford University Press",
            "Harvard University Press",
            "MIT Press",
            "New York Times",
            "Washington Post",
            "Los Angeles Times",
            "Chicago Tribune",
            "Boston Globe",
            "Financial Times",
            "Wall Street Journal",
            "London Review",
            "Beijing Consensus",
            "Sendai Framework",
            "New Urban Agenda",
            "Quito Declaration",
            "Rio Declaration",
            "Rio+20",
            "Cancun Agreement",
            "Copenhagen Accord",
            "Glasgow Climate Pact",
            "Bonn Challenge",
            "Kunming-Montreal",
            # Universities, people, & institutional names (prevent author/org leakage in abstracts)
            "George Washington",
            "Washington University",
            "University of Washington",
            "Washington State University",
            "Victoria University",
            "University of Victoria",
            "Queen Victoria",
            "Lake Victoria",
            "University of Reading",
            "University of Bath",
            "York University",
            "University of York",
            "New York University",
            "Columbia University",
            "British Columbia",
            "University of Georgia",
            "Georgia Tech",
            "Georgia Institute of Technology",
            "Georgia State University",
            "Oxford University",
            "University of Oxford",
            "Cambridge University",
            "University of Cambridge",
            "University of London",
            "University College London",
            "London School of Economics",
            "Imperial College London",
            "King's College London",
            "Queen Mary University of London",
            "University of Manchester",
            "University of Liverpool",
            "University of Bristol",
            "University of Leeds",
            "University of Sheffield",
            "University of Edinburgh",
            "University of Glasgow",
            "University of Birmingham",
            "University of Toronto",
            "University of Chicago",
            "Boston University",
            "Boston College",
            "University of Michigan",
            "University of California",
            "University of Texas",
            "University of Amsterdam",
            "Delft University of Technology",
            "Utrecht University",
            "University of Zurich",
            "ETH Zurich",
            "ETH Zürich",
            "University of Vienna",
            "Technical University of Munich",
            "University of Copenhagen",
            "Stockholm University",
            "University of Helsinki",
            "University of Oslo",
            "University of Tokyo",
            "Kyoto University",
            "Osaka University",
            "Seoul National University",
            "Peking University",
            "Tsinghua University",
            "Fudan University",
            "Shanghai Jiao Tong",
            "Wuhan University",
            "Nanjing University",
            "Zhejiang University",
            "National University of Singapore",
            "University of Hong Kong",
            "Chinese University of Hong Kong",
            "University of Sydney",
            "University of Melbourne",
            "University of Queensland",
            "University of São Paulo",
            "University of Sao Paulo",
            "University of Cape Town",
            "University of Nairobi",
            "University of Lagos",
            "Max Planck Institute",
            "Complexity Science Hub Vienna",
            "Alan Turing Institute",
            "Santa Fe Institute",
            "Senseable City Lab",
            # Common non-geo idioms/nouns
            "Guinea pig",
            "guinea pigs",
            "Guinea savannah",
            "Guinea savanna",
            "Vermont Oxford Network",
            "Indian Ocean",
            "Persian Gulf",
            "English Channel",
            "French fries",
            "Dutch auction",
            "Dutch disease",
            "Greek letter",
            "Latin America",
            "Latin American",
            "Roman numeral",
            "Arabic numeral",
            "Spanish flu",
            "Hong Kong flu",
            "Asian flu",
            "West Nile",
            "Ebola",
            "Zika",
            "China clay",
            "bone china",
            "fine china",
            "orange juice",
            "mobile phone",
            "mobile data",
            "mobile network",
            "mobile device",
            "mobile app",
            "mobile sensing",
            "mobile crowdsensing",
            "mobile telecom",
            "mobile call",
            "mobile positioning",
            "normal distribution",
            "normalizing",
            "reading comprehension",
            "meter reading",
            "sensor reading",
            "bathymetry",
            "thermal bath",
            "nice property",
            "nice feature",
            "split sample",
            "train-test split",
            "data split",
            "modal split",
            "mode split",
            # Ethnic neighborhoods, currency units, regulatory frameworks & economic idioms
            "Little India",
            "Little Italy",
            "Little Tokyo",
            "Little Havana",
            "Little Saigon",
            "Little Korea",
            "Chinatown",
            "Koreatown",
            "Japantown",
            "Dublin Regulation",
            "China Shock",
            "US dollar",
            "US dollars",
            "U.S. dollar",
            "U.S. dollars",
            "Australian dollar",
            "Canadian dollar",
            "Singapore dollar",
            "Hong Kong dollar",
            "New Zealand dollar",
            "Swiss franc",
            "Japanese yen",
            "British pound",
            "Chinese yuan",
            "Indian rupee",
        ],
        # Tokens that MUST be matched strictly case-sensitively (never lowercased)
        # because their lowercase forms are common English words or scientific terms.
        "strict_case_tokens": [
            "US", "U.S.", "USA", "U.S.A.", "UK", "U.K.", "UAE", "DRC", "PRC",
            "NYC", "CDMX", "GTA", "DFW", "HCMC", "AMBA", "NCR",
            "Turkey", "China", "Chile", "Jordan", "Georgia", "Chad", "Mali",
            "Niger", "Oman", "Peru", "Cuba", "Laos", "Fiji", "Togo", "Benin",
            "Guinea", "Malta", "Cyprus", "Haiti", "Kenya", "Ghana", "Libya",
            "Syria", "Yemen", "Sudan", "Egypt", "India", "Japan", "Spain",
            "Italy", "France", "Brazil", "Mexico", "Canada", "Russia", "Poland",
            "Sweden", "Norway", "Greece", "Israel", "Taiwan", "Korea", "Wales",
            "Reading", "Bath", "Nice", "Orange", "Mobile", "Normal", "Split",
            "Victoria", "Cork", "Brest", "Nancy", "Tours", "Metz", "Pau",
            "Leon", "León", "Ghent", "Lincoln", "Madison", "Jackson", "Columbus",
            "Austin", "Charlotte", "Hamilton", "Warren", "Mesa", "Plano",
            "Garland", "Gilbert", "Irvine", "Fremont", "Richmond", "Norfolk",
            "Salem", "Eugene", "Aurora", "Reno", "Darwin", "Perth", "Adelaide",
            "York", "Hull", "Derby", "Chester", "Exeter", "Kent", "Surrey",
            "Sussex", "Essex", "Devon", "Dorset", "Jersey", "Male", "Malé",
            "Palma", "Lima", "Cali", "Baku", "Riga", "Kiev", "Kyiv", "Oslo",
            "Bern", "Graz", "Lyon", "Lille", "Porto", "Kano", "Fez", "Doha",
            "Gaza", "Pune", "Agra", "Wuxi", "Xi'an", "Xian", "Hefei", "Jinan",
        ],
        # High-ambiguity tokens that REQUIRE explicit geographic/spatial context
        # in the local window (±80 chars) to be accepted as a study location.
        "context_required_tokens": [
            "Reading", "Bath", "Nice", "Orange", "Mobile", "Normal", "Split",
            "Victoria", "Cork", "Nancy", "Tours", "Jordan", "Chad", "Mali",
            "Niger", "Guinea", "Turkey", "China", "Chile", "Georgia",
            "Austin", "Charlotte", "Columbus", "Hamilton", "Lincoln", "Madison",
            "Jackson", "Richmond", "Salem", "Eugene", "Aurora", "Darwin",
            "York", "Hull", "Derby", "Chester", "Kent", "Surrey", "Palma",
            "Lima", "Cali", "Salvador", "La Paz", "San Juan", "San Jose",
            "Santiago", "Valencia", "Córdoba", "Cordoba", "Alexandria",
            "Cambridge", "Oxford", "Birmingham", "Portland", "London", "Paris",
            "Washington", "New York", "Korea", "Manhattan", "Brooklyn",
            "Dominica",
        ],
        # Tokens NEVER matched standalone (must appear via explicit multiword alias)
        "never_standalone": [
            "Washington", "Georgia", "San Jose", "Victoria", "Reading",
            "Bath", "Nice", "Orange", "Mobile", "Normal", "Split",
            "Male", "Man", "Jersey", "Salvador", "Corona", "Modena",
        ],
        # Explicit homonym disambiguation rules evaluated against full text
        "homonym_disambiguation": {
            "Georgia": {
                "default_country": None,
                "us_cues": [
                    "Atlanta", "United States", "U.S.", "USA", "US state",
                    "counties", "county", "Southeast", "Savannah", "Augusta",
                    "Athens, GA", "Georgia, USA", "State of Georgia",
                ],
                "ge_cues": [
                    "Tbilisi", "Caucasus", "South Caucasus", "Black Sea",
                    "Armenia", "Azerbaijan", "post-Soviet", "Republic of Georgia",
                    "Georgian", "Batumi",
                ],
                "us_country": "US",
                "ge_country": "GE",
            },
            "London": {
                "default_city_id": "GB:london",
                "alt_city_id": None,
                "alt_cues": ["Ontario", "London, ON", "London, Canada"],
                "alt_country": "CA",
            },
            "Cambridge": {
                "default_city_id": "GB:cambridge",
                "alt_city_id": "US:cambridge-ma",
                "alt_cues": [
                    "Massachusetts", "Boston", "Cambridge, MA", "USA",
                    "United States", "Greater Boston", "Somerville",
                ],
            },
            "Birmingham": {
                "default_city_id": "GB:birmingham",
                "alt_city_id": None,
                "alt_cues": ["Alabama", "Birmingham, AL", "USA", "United States"],
                "alt_country": "US",
            },
            "San Jose": {
                "default_city_id": "US:san-jose",
                "alt_city_id": "CR:san-jose-cr",
                "alt_cues": ["Costa Rica", "Central America", "GAM"],
                "primary_cues": ["California", "Silicon Valley", "Bay Area", "Santa Clara", "USA"],
            },
            "Santiago": {
                "default_city_id": "CL:santiago",
                "exclude_cues": ["Compostela", "Galicia", "Santiago de Cuba", "Cabo Verde", "Dominican"],
            },
            "Valencia": {
                "default_city_id": "ES:valencia",
                "exclude_cues": ["Venezuela", "Carabobo"],
            },
            "Córdoba": {
                "default_city_id": "AR:cordoba",
                "alt_cues": ["Spain", "Andalusia", "Andalucía"],
                "alt_country": "ES",
            },
            "Cordoba": {
                "default_city_id": "AR:cordoba",
                "alt_cues": ["Spain", "Andalusia", "Andalucía"],
                "alt_country": "ES",
            },
            "Alexandria": {
                "default_city_id": "EG:alexandria",
                "exclude_cues": ["Virginia", "Alexandria, VA", "Northern Virginia"],
            },
            "Portland": {
                "default_city_id": "US:portland",
                "exclude_cues": ["Portland cement", "Portland, Maine", "Maine"],
            },
            "Paris": {
                "default_city_id": "FR:paris",
                "exclude_cues": ["Paris, Texas", "Paris, TX"],
            },
            "La Paz": {
                "default_city_id": "BO:la-paz",
                "exclude_cues": ["Baja California", "Mexico", "El Salvador"],
            },
        },
        # Context words that validate a geographic study mention when a token is ambiguous
        "geo_context_prepositions": [
            "in", "across", "of", "for", "from", "around", "near", "within",
            "throughout", "between", "comparing", "study of", "case of",
            "case study", "data from", "evidence from", "sample of",
        ],
        "geo_context_nouns": [
            "city", "cities", "urban", "metropolitan", "metro", "municipality",
            "municipalities", "region", "regions", "country", "countries",
            "nation", "national", "state", "province", "district", "districts",
            "neighborhood", "neighbourhood", "neighborhoods", "neighbourhoods",
            "county", "counties", "census", "population", "residents",
            "inhabitants", "commuters", "commuting", "mobility", "transit",
            "subway", "bus", "bike", "cycling", "traffic", "housing",
            "rent", "real estate", "segregation", "inequality", "migration",
            "mortality", "fertility", "demography", "demographic", "flood",
            "heat", "climate", "emissions", "pollution", "land use", "zoning",
            "sprawl", "density", "accessibility", "segregated", "households",
            "streets", "roads", "spatial", "geographic", "geographical",
            "area", "areas", "capital", "suburbs", "suburban", "rural",
        ],
        # Reject tokens immediately followed/preceded by author/surname/method cues
        "negative_local_cues": [
            "et al.", "University", "Institute", "College", "Press", "Journal",
            "Theorem", "Lemma", "Matrix", "Process", "Distribution", "Distance",
            "Metric", "Protocol", "Convention", "Treaty", "Agreement", "Consensus",
            "Syndrome", "Disease", "Flu", "Cement", "Dispersion",
        ],
    }


def _http_get(url: str, timeout: int = 45, retries: int = 3) -> requests.Response:
    """Perform an HTTPS GET using certifi CA bundle with exponential backoff."""
    last_err: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            resp = requests.get(
                url,
                timeout=timeout,
                verify=certifi.where(),
                headers={"User-Agent": "WhereScienceLooks/1.0 (academic research pipeline)"},
            )
            resp.raise_for_status()
            return resp
        except Exception as exc:
            last_err = exc
            logger.warning("GET %s failed (attempt %d/%d): %s", url, attempt, retries, exc)
            if attempt < retries:
                time.sleep(2.0 * attempt)
    assert last_err is not None
    raise last_err


def fetch_wb_countries() -> dict[str, dict[str, Any]]:
    """Fetch World Bank country directory (ISO2, ISO3, region, incomeLevel, lat/lon)."""
    logger.info("Fetching World Bank country metadata...")
    resp = _http_get(WB_COUNTRIES_URL, timeout=45)
    payload = resp.json()
    if not isinstance(payload, list) or len(payload) < 2:
        raise RuntimeError("Unexpected World Bank country directory payload")
    by_iso2: dict[str, dict[str, Any]] = {}
    for rec in payload[1]:
        region = rec.get("region") or {}
        if region.get("id") == "NA" or not region.get("value"):
            continue  # Skip World Bank aggregate regions
        iso2 = (rec.get("iso2Code") or "").upper().strip()
        if not iso2 or len(iso2) != 2 or not iso2.isalpha():
            continue
        by_iso2[iso2] = {
            "iso2": iso2,
            "iso3": (rec.get("id") or "").upper().strip(),
            "wb_name": (rec.get("name") or "").strip(),
            "region": region.get("value", "").strip(),
            "income_level": ((rec.get("incomeLevel") or {}).get("value") or "Unknown").strip(),
            "capital": (rec.get("capitalCity") or "").strip(),
            "lat": float(rec["latitude"]) if rec.get("latitude") else None,
            "lon": float(rec["longitude"]) if rec.get("longitude") else None,
        }
    logger.info("Fetched %d sovereign/territory country records from World Bank.", len(by_iso2))
    return by_iso2


def fetch_geonames_country_info() -> dict[str, dict[str, Any]]:
    """Fetch GeoNames countryInfo.txt for clean English names, area, population, continent."""
    logger.info("Fetching GeoNames countryInfo.txt...")
    resp = _http_get(GEONAMES_COUNTRY_INFO_URL, timeout=45)
    by_iso2: dict[str, dict[str, Any]] = {}
    for line in resp.text.splitlines():
        if not line or line.startswith("#"):
            continue
        parts = line.split("\t")
        if len(parts) < 9:
            continue
        iso2 = parts[0].strip().upper()
        iso3 = parts[1].strip().upper()
        name = parts[4].strip()
        capital = parts[5].strip()
        area = float(parts[6]) if parts[6] else None
        pop = int(float(parts[7])) if parts[7] else 0
        continent = parts[8].strip().upper()
        if iso2:
            by_iso2[iso2] = {
                "iso2": iso2,
                "iso3": iso3,
                "name": name,
                "capital": capital,
                "area_km2": area,
                "population": pop,
                "continent": continent,
            }
    logger.info("Parsed %d records from GeoNames countryInfo.txt.", len(by_iso2))
    return by_iso2


def fetch_world_bank_indicator(indicator: str) -> dict[str, tuple[float, int]]:
    """Return dict mapping ISO2 country code -> (most_recent_value, year)."""
    url = WB_INDICATOR_URL.format(indicator=indicator)
    logger.info("Fetching World Bank indicator %s...", indicator)
    resp = _http_get(url, timeout=60)
    payload = resp.json()
    if not isinstance(payload, list) or len(payload) < 2 or not payload[1]:
        raise RuntimeError(f"Unexpected World Bank payload for {indicator}")

    latest: dict[str, tuple[float, int]] = {}
    for row in payload[1]:
        val = row.get("value")
        iso2 = (row.get("country") or {}).get("id", "")
        year_str = row.get("date", "")
        if val is None or not iso2 or len(iso2) != 2 or not year_str.isdigit():
            continue
        year = int(year_str)
        # Skip World Bank aggregate pseudo-codes (numeric or regional aggregates like 1A, ZG, EU, XN)
        if not iso2.isalpha():
            continue
        prev = latest.get(iso2)
        if prev is None or year > prev[1]:
            latest[iso2] = (float(val), year)
    logger.info("World Bank %s: extracted %d ISO2 country values.", indicator, len(latest))
    return latest


def fetch_geonames_cities() -> list[dict[str, Any]]:
    """Download and parse GeoNames cities15000.zip into a list of city dicts."""
    logger.info("Downloading GeoNames cities15000.zip...")
    resp = _http_get(GEONAMES_CITIES_URL, timeout=90)
    zf = zipfile.ZipFile(io.BytesIO(resp.content))
    txt_name = next((n for n in zf.namelist() if n.endswith(".txt")), None)
    if not txt_name:
        raise RuntimeError("No .txt file inside cities15000.zip")

    cities: list[dict[str, Any]] = []
    with zf.open(txt_name) as fh:
        reader = csv.reader(io.TextIOWrapper(fh, encoding="utf-8"), delimiter="\t")
        for row in reader:
            if len(row) < 15:
                continue
            try:
                geoname_id = int(row[0])
                name = row[1].strip()
                asciiname = row[2].strip()
                alternatenames = [a.strip() for a in row[3].split(",") if a.strip()]
                lat = float(row[4])
                lon = float(row[5])
                feature_code = row[7].strip()
                country_code = row[8].strip().upper()
                population = int(row[14]) if row[14].isdigit() else 0
            except (ValueError, IndexError):
                continue
            cities.append(
                {
                    "geoname_id": geoname_id,
                    "name": name,
                    "asciiname": asciiname,
                    "alternatenames": alternatenames,
                    "lat": round(lat, 5),
                    "lon": round(lon, 5),
                    "feature_code": feature_code,
                    "country_iso2": country_code,
                    "population": population,
                }
            )
    logger.info("Parsed %d cities from GeoNames cities15000.", len(cities))
    return cities


def _slugify(text: str) -> str:
    import re
    import unicodedata

    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", norm.lower()).strip("-")
    return slug


def build_countries_table(
    wb_countries: dict[str, dict[str, Any]],
    gn_countries: dict[str, dict[str, Any]],
    geonames_cities: list[dict[str, Any]],
    wb_pop: dict[str, tuple[float, int]],
    wb_gdp: dict[str, tuple[float, int]],
    wb_area: dict[str, tuple[float, int]],
) -> list[dict[str, Any]]:
    """Combine World Bank metadata + GeoNames countryInfo + WB indicators for ~215 countries."""
    # Fallback coordinates from each country's capital / largest GeoNames city if WB lacks lat/lon
    city_fallback_coords: dict[str, tuple[float, float]] = {}
    for g in sorted(geonames_cities, key=lambda x: (x["feature_code"] != "PPLC", -x["population"])):
        iso2 = g["country_iso2"]
        if iso2 not in city_fallback_coords:
            city_fallback_coords[iso2] = (g["lat"], g["lon"])

    # Ensure key territories like Taiwan (TW), Palestine (PS), Kosovo (XK), Hong Kong (HK) are included
    all_iso2 = sorted(
        set(wb_countries.keys()) | {"TW", "PS", "XK", "HK", "MO", "PR"}
    )

    countries: list[dict[str, Any]] = []
    for iso2 in all_iso2:
        wb_rec = wb_countries.get(iso2, {})
        gn_rec = gn_countries.get(iso2, {})
        if not wb_rec and not gn_rec:
            continue

        iso3 = wb_rec.get("iso3") or gn_rec.get("iso3") or ""
        # Clean canonical display name: prefer GeoNames English name, else WB name
        common_name = gn_rec.get("name") or wb_rec.get("wb_name") or iso2
        if iso2 == "CZ":
            common_name = "Czechia"
        elif iso2 == "TR":
            common_name = "Turkey"
        elif iso2 == "KR":
            common_name = "South Korea"
        elif iso2 == "KP":
            common_name = "North Korea"
        elif iso2 == "CD":
            common_name = "Democratic Republic of the Congo"
        elif iso2 == "CG":
            common_name = "Republic of the Congo"
        elif iso2 == "CI":
            common_name = "Côte d'Ivoire"
        elif iso2 == "PS":
            common_name = "Palestine"
        elif iso2 == "TW":
            common_name = "Taiwan"
        elif iso2 == "MK":
            common_name = "North Macedonia"
        elif iso2 == "SZ":
            common_name = "Eswatini"
        elif iso2 == "CV":
            common_name = "Cabo Verde"

        lat = wb_rec.get("lat")
        lon = wb_rec.get("lon")
        if lat is None or lon is None:
            fb = city_fallback_coords.get(iso2)
            if fb:
                lat, lon = fb
            elif iso2 == "JG":
                lat, lon = 49.3723, -2.3644
            else:
                lat, lon = 0.0, 0.0
        lat = round(float(lat), 4)
        lon = round(float(lon), 4)

        region = wb_rec.get("region") or CONTINENT_TO_REGION.get(gn_rec.get("continent", ""), "Other")
        income_level = wb_rec.get("income_level") or ("High income" if iso2 == "TW" else "Unknown")
        continent = gn_rec.get("continent") or ""

        supp = SUPPLEMENTAL_DENOMINATORS.get(iso2, {})
        if iso2 in wb_pop:
            pop, pop_year = int(round(wb_pop[iso2][0])), wb_pop[iso2][1]
            pop_source = "world_bank"
        elif "population" in supp:
            pop, pop_year = int(supp["population"]), int(supp["pop_year"])
            pop_source = "supplement"
        else:
            pop = int(gn_rec.get("population") or 0)
            pop_year = 2023
            pop_source = "geonames"

        if iso2 in wb_gdp:
            gdp_usd, gdp_year = round(wb_gdp[iso2][0], 2), wb_gdp[iso2][1]
            gdp_source = "world_bank"
        elif "gdp_usd" in supp:
            gdp_usd, gdp_year = float(supp["gdp_usd"]), int(supp["gdp_year"])
            gdp_source = "supplement"
        else:
            gdp_usd, gdp_year = None, None
            gdp_source = "missing"

        if iso2 in wb_area:
            area_km2, area_year = round(wb_area[iso2][0], 2), wb_area[iso2][1]
            area_source = "world_bank"
        elif "area_km2" in supp:
            area_km2, area_year = float(supp["area_km2"]), int(supp["area_year"])
            area_source = "supplement"
        else:
            raw_area = gn_rec.get("area_km2")
            area_km2 = round(float(raw_area), 2) if raw_area and float(raw_area) > 0 else None
            area_year = 2023 if area_km2 else None
            area_source = "geonames" if area_km2 else "missing"

        aliases_set: list[str] = []
        for candidate in COUNTRY_ALIAS_OVERRIDES.get(iso2, []):
            if candidate not in aliases_set:
                aliases_set.append(candidate)
        if common_name and common_name not in aliases_set:
            aliases_set.insert(0, common_name)

        countries.append(
            {
                "iso2": iso2,
                "iso3": iso3,
                "name": common_name,
                "wb_name": wb_rec.get("wb_name") or common_name,
                "region": region,
                "continent": continent,
                "income_level": income_level,
                "capital": wb_rec.get("capital") or gn_rec.get("capital") or "",
                "lat": lat,
                "lon": lon,
                "population": pop,
                "pop_year": pop_year,
                "pop_source": pop_source,
                "gdp_usd": gdp_usd,
                "gdp_year": gdp_year,
                "gdp_source": gdp_source,
                "area_km2": area_km2,
                "area_year": area_year,
                "area_source": area_source,
                "aliases": aliases_set,
            }
        )

    countries.sort(key=lambda c: c["iso2"])
    logger.info(
        "Built countries table: %d countries (%d with population, %d with GDP, %d with area).",
        len(countries),
        sum(1 for c in countries if c["population"] and c["population"] > 0),
        sum(1 for c in countries if c["gdp_usd"] is not None),
        sum(1 for c in countries if c["area_km2"] is not None),
    )
    return countries


def build_cities_table(
    geonames_cities: list[dict[str, Any]],
    countries_by_iso2: dict[str, dict[str, Any]],
    target_total: int = 360,
) -> list[dict[str, Any]]:
    """Build ~350–380 clean global cities from curated specs + top GeoNames cities/capitals."""
    # Index GeoNames by (country_iso2, lower name/asciiname) keeping highest-population record
    by_country_name: dict[tuple[str, str], dict[str, Any]] = {}
    for g in geonames_cities:
        iso2 = g["country_iso2"]
        for nm in {g["name"].lower(), g["asciiname"].lower()}:
            key = (iso2, nm)
            prev = by_country_name.get(key)
            if prev is None or g["population"] > prev["population"]:
                by_country_name[key] = g

    selected: list[dict[str, Any]] = []
    used_geoname_ids: set[int] = set()
    used_city_ids: set[str] = set()

    # 1. Resolve all curated priority cities first
    for spec in CURATED_CITY_SPECS:
        iso2 = spec["country"]
        if iso2 not in countries_by_iso2:
            continue
        match_key = (iso2, spec["match_geoname"].lower())
        g = by_country_name.get(match_key)
        if g is None:
            # Fallback: scan country's cities for exact match in alternatenames
            candidates = [
                c
                for c in geonames_cities
                if c["country_iso2"] == iso2
                and (
                    c["name"].lower() == spec["match_geoname"].lower()
                    or c["asciiname"].lower() == spec["match_geoname"].lower()
                    or spec["match_geoname"] in c["alternatenames"]
                )
            ]
            if candidates:
                g = max(candidates, key=lambda x: x["population"])
        if g is None:
            logger.warning("Curated city not found in GeoNames: %s (%s)", spec["name"], iso2)
            continue

        city_id = f"{iso2}:{_slugify(spec['name'])}"
        if city_id in used_city_ids:
            continue
        used_city_ids.add(city_id)
        used_geoname_ids.add(g["geoname_id"])

        country_rec = countries_by_iso2[iso2]
        selected.append(
            {
                "city_id": city_id,
                "geoname_id": g["geoname_id"],
                "name": spec["name"],
                "country_iso2": iso2,
                "country_name": country_rec["name"],
                "region": country_rec["region"],
                "lat": g["lat"],
                "lon": g["lon"],
                "population": g["population"],
                "is_capital": g["feature_code"] == "PPLC",
                "curated": True,
                "aliases": list(dict.fromkeys(spec["aliases"])),
            }
        )

    # 2. Add remaining national capitals (PPLC) with population >= 150,000 for global coverage
    #    and avoid extremely short/ambiguous names unless multiword.
    blacklisted_auto_names = {
        "Male", "Malé", "Suva", "Apia", "Dili", "Praia", "Banjul", "Moroni",
        "Victoria", "George Town", "Hamilton", "Saint John", "San Jose",
        "Reading", "Bath", "Nice", "Orange", "Mobile", "Normal", "Split",
        "York", "Hull", "Cork", "Leon", "León", "Salta", "Santa Fe",
        "San Luis", "San Miguel", "Santa Cruz", "San Pedro", "San Carlos",
        "San Fernando", "San Rafael", "San Francisco", "Santiago", "Valencia",
        "Cordoba", "Córdoba", "Granada", "Toledo", "Kingston",
        "Georgetown", "Alexandria", "Tripoli", "Lincoln", "Madison", "Jackson",
        "Warren", "Aurora", "Mesa", "Plano", "Garland", "Gilbert", "Salem",
        "Fremont", "Richmond", "Norfolk", "Reno", "Columbus", "Charlotte",
        "Austin", "Arlington", "Bakersfield", "Anaheim", "Riverside",
        "Stockton", "Lexington", "Newark", "Buffalo", "Rochester", "Tacoma",
    }

    existing_alias_lower = {
        a.lower() for city in selected for a in city["aliases"]
    }

    capitals = [
        g
        for g in geonames_cities
        if g["feature_code"] == "PPLC"
        and g["geoname_id"] not in used_geoname_ids
        and g["country_iso2"] in countries_by_iso2
        and g["population"] >= 150_000
    ]
    capitals.sort(key=lambda x: -x["population"])

    for g in capitals:
        if len(selected) >= target_total:
            break
        name = g["asciiname"] or g["name"]
        if len(name) < 4 or name in blacklisted_auto_names or name.lower() in existing_alias_lower:
            continue
        iso2 = g["country_iso2"]
        city_id = f"{iso2}:{_slugify(name)}"
        if city_id in used_city_ids:
            continue
        used_city_ids.add(city_id)
        used_geoname_ids.add(g["geoname_id"])
        aliases = list(dict.fromkeys([g["name"], g["asciiname"]]))
        for a in aliases:
            existing_alias_lower.add(a.lower())
        country_rec = countries_by_iso2[iso2]
        selected.append(
            {
                "city_id": city_id,
                "geoname_id": g["geoname_id"],
                "name": name,
                "country_iso2": iso2,
                "country_name": country_rec["name"],
                "region": country_rec["region"],
                "lat": g["lat"],
                "lon": g["lon"],
                "population": g["population"],
                "is_capital": True,
                "curated": False,
                "aliases": aliases,
            }
        )

    # 3. Fill remaining slots up to target_total with highest-population global cities
    #    (prioritizing population >= 1,000,000, non-ambiguous names, max 25 per country)
    country_counts: dict[str, int] = {}
    for c in selected:
        country_counts[c["country_iso2"]] = country_counts.get(c["country_iso2"], 0) + 1

    remaining = [
        g
        for g in geonames_cities
        if g["geoname_id"] not in used_geoname_ids
        and g["country_iso2"] in countries_by_iso2
        and g["population"] >= 800_000
    ]
    remaining.sort(key=lambda x: -x["population"])

    for g in remaining:
        if len(selected) >= target_total:
            break
        iso2 = g["country_iso2"]
        if country_counts.get(iso2, 0) >= 25:
            continue
        name = g["asciiname"] or g["name"]
        if len(name) < 5 or name in blacklisted_auto_names or name.lower() in existing_alias_lower:
            continue
        city_id = f"{iso2}:{_slugify(name)}"
        if city_id in used_city_ids:
            continue
        used_city_ids.add(city_id)
        used_geoname_ids.add(g["geoname_id"])
        country_counts[iso2] = country_counts.get(iso2, 0) + 1
        aliases = list(dict.fromkeys([g["name"], g["asciiname"]]))
        for a in aliases:
            existing_alias_lower.add(a.lower())
        country_rec = countries_by_iso2[iso2]
        selected.append(
            {
                "city_id": city_id,
                "geoname_id": g["geoname_id"],
                "name": name,
                "country_iso2": iso2,
                "country_name": country_rec["name"],
                "region": country_rec["region"],
                "lat": g["lat"],
                "lon": g["lon"],
                "population": g["population"],
                "is_capital": g["feature_code"] == "PPLC",
                "curated": False,
                "aliases": aliases,
            }
        )

    selected.sort(key=lambda c: (-c["population"], c["city_id"]))
    logger.info(
        "Built cities gazetteer: %d cities across %d countries (%d curated).",
        len(selected),
        len({c["country_iso2"] for c in selected}),
        sum(1 for c in selected if c["curated"]),
    )
    return selected


def build_gazetteer(force: bool = False) -> dict[str, Any]:
    """Download/build all geographic reference tables into data/atlas/geo_ref/."""
    GEO_REF_DIR.mkdir(parents=True, exist_ok=True)
    meta_path = GEO_REF_DIR / "metadata.json"
    if (
        not force
        and meta_path.exists()
        and (GEO_REF_DIR / "countries.json").exists()
        and (GEO_REF_DIR / "cities.json").exists()
        and (GEO_REF_DIR / "disambiguation_rules.json").exists()
        and (GEO_REF_DIR / "subnational_regions.json").exists()
    ):
        logger.info("Geographic reference files already exist at %s (use --force to rebuild).", GEO_REF_DIR)
        return json.loads(meta_path.read_text(encoding="utf-8"))

    # Verify SSL context using certifi works
    _ = ssl.create_default_context(cafile=certifi.where())

    wb_countries = fetch_wb_countries()
    gn_countries = fetch_geonames_country_info()
    wb_pop = fetch_world_bank_indicator("SP.POP.TOTL")
    wb_gdp = fetch_world_bank_indicator("NY.GDP.MKTP.CD")
    wb_area = fetch_world_bank_indicator("AG.LND.TOTL.K2")
    geonames = fetch_geonames_cities()

    countries = build_countries_table(wb_countries, gn_countries, geonames, wb_pop, wb_gdp, wb_area)
    countries_by_iso2 = {c["iso2"]: c for c in countries}
    cities = build_cities_table(geonames, countries_by_iso2, target_total=360)
    rules = build_disambiguation_rules()

    (GEO_REF_DIR / "countries.json").write_text(
        json.dumps(countries, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (GEO_REF_DIR / "cities.json").write_text(
        json.dumps(cities, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (GEO_REF_DIR / "subnational_regions.json").write_text(
        json.dumps(SUBNATIONAL_REGIONS, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (GEO_REF_DIR / "disambiguation_rules.json").write_text(
        json.dumps(rules, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    metadata = {
        "built_at_utc": datetime.now(UTC).isoformat(),
        "sources": {
            "countries": "World Bank API v2 (country directory + SP.POP.TOTL, NY.GDP.MKTP.CD, AG.LND.TOTL.K2) + GeoNames countryInfo.txt",
            "cities": "GeoNames cities15000 + curated urban-science hubs",
            "supplements": list(SUPPLEMENTAL_DENOMINATORS.keys()),
        },
        "counts": {
            "countries": len(countries),
            "countries_with_pop": sum(1 for c in countries if c["population"] and c["population"] > 0),
            "countries_with_gdp": sum(1 for c in countries if c["gdp_usd"] is not None),
            "countries_with_area": sum(1 for c in countries if c["area_km2"] is not None),
            "cities": len(cities),
            "city_countries": len({c["country_iso2"] for c in cities}),
            "subnational_aliases": sum(len(v) for v in SUBNATIONAL_REGIONS.values()),
            "masked_phrases": len(rules["masked_phrases"]),
        },
    }
    meta_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("Saved geographic reference tables to %s", GEO_REF_DIR)
    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Build the Where Science Looks geographic gazetteer & denominators.")
    parser.add_argument("--force", action="store_true", help="Rebuild even if files exist.")
    args = parser.parse_args()
    meta = build_gazetteer(force=args.force)
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()

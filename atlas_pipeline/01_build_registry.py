"""Step 1: Build and live-verify the Spatial Science Atlas registry.

Uses zero-credit OpenAlex singleton lookups backed by ROR v2 (for institutions)
and ORCID v3 public expanded-search (for PIs), with optional OpenAlex /authors
fallback when OPENALEX_API_KEY is available.

Outputs:
  data/atlas/registry_verified.json
"""

from __future__ import annotations

import json
import re
import unicodedata
from datetime import UTC, datetime
from typing import Any

from atlas_pipeline import (
    ORCID_BASE,
    ROR_BASE,
    OpenAlexClient,
    ensure_data_dir,
    strip_openalex_prefix,
)

# ---------------------------------------------------------------------------
# 25 Curated Core Journals (live-verified OpenAlex Source IDs + 2018-2026 counts)
# ---------------------------------------------------------------------------
CORE_JOURNALS_SPEC: list[dict[str, Any]] = [
    # Pillar 1: Urban / Regional Economics & Urban Studies
    {"source_id": "S147692640", "name": "Journal of Urban Economics", "pillar": "urban_economics", "works_2018_2026_count": 458},
    {"source_id": "S107631327", "name": "Regional Science and Urban Economics", "pillar": "urban_economics", "works_2018_2026_count": 614},
    {"source_id": "S65528657", "name": "Journal of Regional Science", "pillar": "urban_economics", "works_2018_2026_count": 453},
    {"source_id": "S7161550", "name": "Spatial Economic Analysis", "pillar": "urban_economics", "works_2018_2026_count": 331},
    {"source_id": "S50366009", "name": "Urban Studies", "pillar": "urban_studies", "works_2018_2026_count": 1622},
    {"source_id": "S137445289", "name": "Cities", "pillar": "urban_studies", "works_2018_2026_count": 5093},
    {"source_id": "S87933477", "name": "Environment and Planning A: Economy and Space", "pillar": "urban_studies", "works_2018_2026_count": 932},
    {"source_id": "S4210191690", "name": "Environment and Planning B: Urban Analytics and City Science", "pillar": "spatial_data_science", "works_2018_2026_count": 1144},
    # Pillar 2: Spatial Data Science, GIS, Mobility & Transport
    {"source_id": "S60115552", "name": "Computers, Environment and Urban Systems", "pillar": "spatial_data_science", "works_2018_2026_count": 907},
    {"source_id": "S111872859", "name": "International Journal of Geographical Information Science", "pillar": "spatial_data_science", "works_2018_2026_count": 1002},
    {"source_id": "S159894308", "name": "Geographical Analysis", "pillar": "spatial_data_science", "works_2018_2026_count": 301},
    {"source_id": "S4390297069", "name": "Nature Cities", "pillar": "urban_science", "works_2018_2026_count": 461},
    {"source_id": "S2504380752", "name": "EPJ Data Science", "pillar": "spatial_data_science", "works_2018_2026_count": 583},
    {"source_id": "S80150607", "name": "Journal of Transport Geography", "pillar": "human_mobility", "works_2018_2026_count": 2178},
    {"source_id": "S64511102", "name": "Transportation Research Part C: Emerging Technologies", "pillar": "human_mobility", "works_2018_2026_count": 3302},
    {"source_id": "S159637997", "name": "Transportation Research Part A: Policy and Practice", "pillar": "human_mobility", "works_2018_2026_count": 2764},
    {"source_id": "S2764874763", "name": "Travel Behaviour and Society", "pillar": "human_mobility", "works_2018_2026_count": 1208},
    {"source_id": "S104597489", "name": "Landscape and Urban Planning", "pillar": "urban_science", "works_2018_2026_count": 1799},
    # Pillar 3: Demography, Population & Migration
    {"source_id": "S30543418", "name": "Demography", "pillar": "demography", "works_2018_2026_count": 824},
    {"source_id": "S32314625", "name": "Population and Development Review", "pillar": "demography", "works_2018_2026_count": 526},
    {"source_id": "S184793761", "name": "Demographic Research", "pillar": "demography", "works_2018_2026_count": 797},
    {"source_id": "S79946630", "name": "Population, Space and Place", "pillar": "demography", "works_2018_2026_count": 1089},
    {"source_id": "S4210206495", "name": "European Journal of Population", "pillar": "demography", "works_2018_2026_count": 298},
    {"source_id": "S3035070908", "name": "Genus", "pillar": "demography", "works_2018_2026_count": 261},
    {"source_id": "S90857023", "name": "International Migration Review", "pillar": "demography", "works_2018_2026_count": 643},
]

# ---------------------------------------------------------------------------
# 65 Flagship Global Research Groups / Centers
# ---------------------------------------------------------------------------
GROUPS_SPEC: list[dict[str, Any]] = [
    # ======================== UK & IRELAND (12) ========================
    {
        "group_id": "ucl-casa",
        "name": "Centre for Advanced Spatial Analysis (CASA)",
        "short_name": "UCL CASA",
        "institution_query": "University College London",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "urban_science", "human_mobility"],
        "strong_patterns": ["Centre for Advanced Spatial Analysis", "Center for Advanced Spatial Analysis"],
        "parent_scoped_patterns": ["CASA", "Bartlett Centre for Advanced Spatial Analysis"],
        "pi_names": [
            "Michael Batty",
            "Elsa Arcaute",
            "Adam Dennett",
            "Andrew Hudson-Smith",
            "Chen Zhong",
            "Duncan Smith",
            "Roberto Murcio",
        ],
    },
    {
        "group_id": "oxford-lcds",
        "name": "Leverhulme Centre for Demographic Science (LCDS)",
        "short_name": "Oxford LCDS",
        "institution_query": "University of Oxford",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["demography", "spatial_data_science"],
        "strong_patterns": ["Leverhulme Centre for Demographic Science", "Leverhulme Center for Demographic Science"],
        "parent_scoped_patterns": ["LCDS", "Demographic Science"],
        "pi_names": [
            "Melinda Mills",
            "Ridhi Kashyap",
            "Jennifer Beam Dowd",
            "José Manuel Aburto",
            "Charles Rahal",
            "Per Block",
        ],
    },
    {
        "group_id": "oxford-oii",
        "name": "Oxford Internet Institute (OII)",
        "short_name": "Oxford OII",
        "institution_query": "University of Oxford",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "complex_systems", "urban_science"],
        "strong_patterns": ["Oxford Internet Institute"],
        "parent_scoped_patterns": ["OII"],
        "pi_names": [
            "Mark Graham",
            "Ralph Schroeder",
            "Scott Hale",
            "Bernie Hogan",
            "Fabian Stephany",
            "Taha Yasseri",
        ],
    },
    {
        "group_id": "lse-cities-spatial",
        "name": "LSE Cities & Spatial Economics Research Centre",
        "short_name": "LSE Spatial / Cities",
        "institution_query": "London School of Economics and Political Science",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["urban_economics", "urban_science"],
        "strong_patterns": [
            "Spatial Economics Research Centre",
            "LSE Cities",
            "What Works Centre for Local Economic Growth",
            "Centre for Economic Performance",
        ],
        "parent_scoped_patterns": ["Geography and Environment", "SERC", "Urban"],
        "pi_names": [
            "Henry Overman",
            "Stephen Gibbons",
            "Olmo Silva",
            "Andrés Rodríguez-Pose",
            "Philipp Rode",
            "Riccardo Crescenzi",
            "Vernon Henderson",
        ],
    },
    {
        "group_id": "liverpool-gdsl",
        "name": "Geographic Data Science Lab (GDSL)",
        "short_name": "Liverpool GDSL",
        "institution_query": "University of Liverpool",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "demography", "human_mobility"],
        "strong_patterns": ["Geographic Data Science Lab", "Geographic Data Science"],
        "parent_scoped_patterns": ["GDSL", "Geography and Planning"],
        "pi_names": [
            "Alex Singleton",
            "Dani Arribas-Bel",
            "Francisco Rowe",
            "Martin Fleischmann",
            "Alessia Calafiore",
            "Elisabetta Pietrostefani",
        ],
    },
    {
        "group_id": "bristol-geog",
        "name": "University of Bristol Quantitative Geography & Spatial Science",
        "short_name": "Bristol Geography",
        "institution_query": "University of Bristol",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "urban_science", "demography"],
        "strong_patterns": ["Bristol Quantitative Geography"],
        "parent_scoped_patterns": ["School of Geographical Sciences", "Geographical Sciences"],
        "pi_names": [
            "Richard Harris",
            "Levi Wolf",
            "Emmanouil Tranos",
            "Kelvyn Jones",
            "Sean Fox",
            "Winnie Wang",
        ],
    },
    {
        "group_id": "leeds-cdrc",
        "name": "Consumer Data Research Centre (CDRC) & Leeds Institute for Data Analytics",
        "short_name": "Leeds CDRC / CSAP",
        "institution_query": "University of Leeds",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "human_mobility", "urban_science"],
        "strong_patterns": [
            "Consumer Data Research Centre",
            "Centre for Spatial Analysis and Policy",
            "Leeds Institute for Data Analytics",
        ],
        "parent_scoped_patterns": ["CDRC", "CSAP", "LIDA", "Institute for Transport Studies", "School of Geography"],
        "pi_names": [
            "Mark Birkin",
            "Alison Heppenstall",
            "Nick Malleson",
            "Robin Lovelace",
            "Nik Lomax",
            "Ed Manley",
        ],
    },
    {
        "group_id": "turing-urban",
        "name": "The Alan Turing Institute — Urban Analytics Programme",
        "short_name": "Alan Turing Urban",
        "institution_query": "The Alan Turing Institute",
        "country_code": "GB",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "urban_science"],
        "strong_patterns": ["Alan Turing Institute"],
        "parent_scoped_patterns": ["Urban Analytics"],
        "pi_names": [
            "Mark Birkin",
            "Alison Heppenstall",
            "Dani Arribas-Bel",
            "Nick Malleson",
            "Levi Wolf",
            "Elsa Arcaute",
        ],
    },
    {
        "group_id": "glasgow-ubdc",
        "name": "Urban Big Data Centre (UBDC)",
        "short_name": "Glasgow UBDC",
        "institution_query": "University of Glasgow",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["urban_science", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Urban Big Data Centre", "Urban Big Data Center"],
        "parent_scoped_patterns": ["UBDC", "Urban Studies"],
        "pi_names": [
            "Nick Bailey",
            "David McArthur",
            "Jing Yao",
            "Qunshan Zhao",
            "Jinhyun Hong",
            "Ana Basiri",
        ],
    },
    {
        "group_id": "southampton-worldpop",
        "name": "WorldPop & Centre for Population Change (Southampton)",
        "short_name": "Southampton WorldPop",
        "institution_query": "University of Southampton",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["demography", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["WorldPop", "Centre for Population Change"],
        "parent_scoped_patterns": ["Geography and Environmental Science", "Social Statistics and Demography"],
        "pi_names": [
            "Andrew Tatem",
            "Alessandro Sorichetta",
            "Shengjie Lai",
            "Maksym Bondarenko",
            "Attila Lázár",
            "Jakub Bijak",
        ],
    },
    {
        "group_id": "standrews-cpc",
        "name": "University of St Andrews Spatial & Population Science",
        "short_name": "St Andrews Population",
        "institution_query": "University of St Andrews",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["demography", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Bell Edwards Geographic Data Institute"],
        "parent_scoped_patterns": ["Geography and Sustainable Development", "Centre for Population Change"],
        "pi_names": [
            "Hill Kulu",
            "Urška Demšar",
            "Júlia Mikolai",
            "Nissa Finney",
            "Fernando Benitez-Paez",
            "Jed Long",
        ],
    },
    {
        "group_id": "edinburgh-geo",
        "name": "University of Edinburgh Spatial & Health Geography (CRESH)",
        "short_name": "Edinburgh Spatial",
        "institution_query": "University of Edinburgh",
        "country_code": "GB",
        "entity_type": "university_lab",
        "region": "UK & Ireland",
        "subfields": ["spatial_data_science", "demography", "urban_science"],
        "strong_patterns": ["Centre for Research on Environment, Society and Health"],
        "parent_scoped_patterns": ["CRESH", "School of GeoSciences", "Institute of Geography"],
        "pi_names": [
            "Jamie Pearce",
            "Niamh Shortt",
            "Chris Dibben",
            "Bruce Gittings",
            "Elizabeth Richardson",
            "Tom Clemens",
        ],
    },

    # ======================== CONTINENTAL EUROPE (24) ========================
    {
        "group_id": "csh-vienna",
        "name": "Complexity Science Hub (CSH Vienna)",
        "short_name": "CSH Vienna",
        "institution_query": "Complexity Science Hub Vienna",
        "country_code": "AT",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "Continental Europe",
        "subfields": ["complex_systems", "urban_science", "human_mobility"],
        "strong_patterns": ["Complexity Science Hub"],
        "parent_scoped_patterns": ["CSH"],
        "pi_names": [
            "Stefan Thurner",
            "Peter Klimek",
            "Rafael Prieto-Curiel",
            "Vito Servedio",
            "Johannes Wachs",
            "Fariba Karimi",
            "Frank Neffke",
        ],
    },
    {
        "group_id": "mpidr",
        "name": "Max Planck Institute for Demographic Research (MPIDR)",
        "short_name": "MPIDR Rostock",
        "institution_query": "Max Planck Institute for Demographic Research",
        "country_code": "DE",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "all_works",
        "region": "Continental Europe",
        "subfields": ["demography", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Max Planck Institute for Demographic Research", "MPIDR"],
        "parent_scoped_patterns": ["Demographic Research"],
        "pi_names": [
            "Emilio Zagheni",
            "Mikko Myrskylä",
            "Diego Alburez-Gutierrez",
            "Daniela Perrotta",
            "Ugofilippo Basellini",
            "Enrique Acosta",
        ],
    },
    {
        "group_id": "eth-ivt",
        "name": "ETH Zurich IVT & Mobility Information Engineering",
        "short_name": "ETH Zurich IVT/MIE",
        "institution_query": "ETH Zurich",
        "country_code": "CH",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "spatial_data_science", "urban_science"],
        "strong_patterns": [
            "Institute for Transport Planning and Systems",
            "Institute of Cartography and Geoinformation",
            "Mobility Information Engineering",
        ],
        "parent_scoped_patterns": ["IVT", "IKG", "Spatial Development and Urban Policy", "SPUR"],
        "pi_names": [
            "Kay Axhausen",
            "Martin Raubal",
            "Francesco Corman",
            "Dirk Helbing",
            "Anastasios Kouvelas",
            "David Kaufmann",
            "Henry Martin",
        ],
    },
    {
        "group_id": "tu-delft-urban",
        "name": "TU Delft Urbanism, 3D Geoinformation & Transport",
        "short_name": "TU Delft Urban",
        "institution_query": "Delft University of Technology",
        "country_code": "NL",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["urban_science", "human_mobility", "spatial_data_science"],
        "strong_patterns": ["3D Geoinformation", "Department of Transport and Planning"],
        "parent_scoped_patterns": ["Urbanism", "Transport and Planning", "OTB", "Built Environment"],
        "pi_names": [
            "Maarten van Ham",
            "Oded Cats",
            "Serge Hoogendoorn",
            "Jantien Stoter",
            "Bert van Wee",
            "Maarten Kroesen",
            "Trivik Verma",
        ],
    },
    {
        "group_id": "utrecht-geo",
        "name": "Utrecht University Human Geography & Spatial Planning",
        "short_name": "Utrecht Geography",
        "institution_query": "Utrecht University",
        "country_code": "NL",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["spatial_data_science", "urban_economics", "human_mobility"],
        "strong_patterns": ["Human Geography and Spatial Planning"],
        "parent_scoped_patterns": ["Human Geography", "Spatial Planning", "Geosciences"],
        "pi_names": [
            "Dick Ettema",
            "Marco Helbich",
            "Ron Boschma",
            "Frank van Oort",
            "Simon Scheider",
            "Judith Verstegen",
        ],
    },
    {
        "group_id": "uva-cus",
        "name": "University of Amsterdam Centre for Urban Studies (CUS)",
        "short_name": "UvA Urban Studies",
        "institution_query": "University of Amsterdam",
        "country_code": "NL",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["urban_science", "human_mobility", "demography"],
        "strong_patterns": ["Centre for Urban Studies", "Center for Urban Studies"],
        "parent_scoped_patterns": ["CUS", "Urban Planning", "Human Geography, Planning and International Development"],
        "pi_names": [
            "Marco te Brömmelstroet",
            "Willem Boterman",
            "Sako Musterd",
            "Cody Hochstenbach",
            "Justus Uitermark",
            "Luca Bertolini",
        ],
    },
    {
        "group_id": "epfl-lasur-luts",
        "name": "EPFL Urban Sociology (LASUR) & Transport Systems (LUTS/TRANSP-OR)",
        "short_name": "EPFL LASUR / LUTS",
        "institution_query": "École Polytechnique Fédérale de Lausanne",
        "country_code": "CH",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "urban_science", "spatial_data_science"],
        "strong_patterns": [
            "Laboratory of Urban Sociology",
            "Urban Transport Systems Laboratory",
            "Transport and Mobility Laboratory",
        ],
        "parent_scoped_patterns": ["LASUR", "LUTS", "TRANSP-OR", "CEAT"],
        "pi_names": [
            "Vincent Kaufmann",
            "Michel Bierlaire",
            "Nikolas Geroliminis",
            "Gabriele Manoli",
            "Devis Tuia",
            "Emanuele Strano",
        ],
    },
    {
        "group_id": "sciencespo-cities",
        "name": "Sciences Po Urban School / CEE / LIEPP",
        "short_name": "Sciences Po Cities",
        "institution_query": "Sciences Po",
        "country_code": "FR",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["urban_science", "urban_economics"],
        "strong_patterns": ["Sciences Po Urban School"],
        "parent_scoped_patterns": ["LIEPP", "Centre d'études européennes", "CEE", "OSC", "CRIS", "Urban School"],
        "pi_names": [
            "Patrick Le Galès",
            "Marco Oberti",
            "Tommaso Vitale",
            "Sukriti Issar",
            "Pierre-Philippe Combes",
            "Etienne Wasmer",
        ],
    },
    {
        "group_id": "cnrs-geocites",
        "name": "UMR Géographie-cités & Paris School of Economics (Spatial)",
        "short_name": "Géographie-cités / PSE",
        "institution_query": "Géographie-cités",
        "country_code": "FR",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "all_works",
        "region": "Continental Europe",
        "subfields": ["urban_science", "spatial_data_science", "urban_economics"],
        "strong_patterns": ["Géographie-cités", "Geographie-cites", "Paris School of Economics"],
        "parent_scoped_patterns": ["UMR 8504"],
        "pi_names": [
            "Denise Pumain",
            "Céline Rozenblat",
            "Marc Barthelemy",
            "Clémentine Cottineau",
            "Florent Le Néchet",
            "Laurent Gobillon",
        ],
    },
    {
        "group_id": "isi-turin",
        "name": "ISI Foundation (Turin)",
        "short_name": "ISI Foundation",
        "institution_query": "ISI Foundation",
        "country_code": "IT",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "complex_systems", "spatial_data_science"],
        "strong_patterns": ["ISI Foundation", "Institute for Scientific Interchange"],
        "parent_scoped_patterns": ["ISI"],
        "pi_names": [
            "Ciro Cattuto",
            "Daniela Paolotti",
            "Michele Tizzoni",
            "Laetitia Gauvin",
            "Leo Ferres",
            "Kyriaki Kalimeri",
        ],
    },
    {
        "group_id": "cnr-isti-kdd",
        "name": "CNR-ISTI Knowledge Discovery and Data Mining Lab (KDD Lab)",
        "short_name": "CNR-ISTI KDD Lab",
        "institution_query": "Institute of Information Science and Technologies",
        "country_code": "IT",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "spatial_data_science", "complex_systems"],
        "strong_patterns": ["Knowledge Discovery and Data Mining Laboratory", "KDD Lab", "KDDLab"],
        "parent_scoped_patterns": ["ISTI-CNR", "ISTI"],
        "pi_names": [
            "Fosca Giannotti",
            "Dino Pedreschi",
            "Luca Pappalardo",
            "Mirco Nanni",
            "Salvatore Rinzivillo",
            "Roberto Trasarti",
        ],
    },
    {
        "group_id": "polimi-dastu",
        "name": "Politecnico di Milano — DAStU & Regional Economics",
        "short_name": "PoliMi DAStU",
        "institution_query": "Politecnico di Milano",
        "country_code": "IT",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["urban_economics", "urban_science", "human_mobility"],
        "strong_patterns": [
            "Department of Architecture and Urban Studies",
            "Dipartimento di Architettura e Studi Urbani",
        ],
        "parent_scoped_patterns": ["DAStU", "ABC", "Urban Studies", "Regional Economics"],
        "pi_names": [
            "Roberta Capello",
            "Andrea Caragliu",
            "Roberto Camagni",
            "Paola Pucci",
            "Marco Brambilla",
            "Francesco Pierri",
        ],
    },
    {
        "group_id": "ifisc-palma",
        "name": "IFISC (Institute for Cross-Disciplinary Physics and Complex Systems)",
        "short_name": "IFISC Palma",
        "institution_query": "Instituto de Física Interdisciplinar y Sistemas Complejos",
        "country_code": "ES",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "Continental Europe",
        "subfields": ["complex_systems", "human_mobility", "urban_science"],
        "strong_patterns": [
            "Institute for Cross-Disciplinary Physics and Complex Systems",
            "Instituto de Física Interdisciplinar y Sistemas Complejos",
            "IFISC",
        ],
        "parent_scoped_patterns": ["CSIC-UIB"],
        "pi_names": [
            "José Ramasco",
            "Maxi San Miguel",
            "Sandro Meloni",
            "Víctor Eguíluz",
            "Mattia Mazzoli",
            "Aleix Bassolas",
        ],
    },
    {
        "group_id": "urv-complex",
        "name": "Universitat Rovira i Virgili — Alephsys / Complex Systems",
        "short_name": "URV Complex Systems",
        "institution_query": "Universitat Rovira i Virgili",
        "country_code": "ES",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["complex_systems", "human_mobility"],
        "strong_patterns": ["Alephsys"],
        "parent_scoped_patterns": ["Computer Engineering and Mathematics", "Enginyeria Informàtica i Matemàtiques"],
        "pi_names": [
            "Alex Arenas",
            "Sergio Gómez",
            "Clara Granell",
            "Roger Guimerà",
            "Marta Sales-Pardo",
            "Manlio De Domenico",
        ],
    },
    {
        "group_id": "ced-barcelona",
        "name": "Centre d'Estudis Demogràfics (CED Barcelona)",
        "short_name": "CED Barcelona",
        "institution_query": "Centre d'Estudis Demogràfics",
        "country_code": "ES",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "all_works",
        "region": "Continental Europe",
        "subfields": ["demography", "urban_science"],
        "strong_patterns": ["Centre d'Estudis Demogràfics", "Center for Demographic Studies", "Centre d’Estudis Demogràfics"],
        "parent_scoped_patterns": ["CED"],
        "pi_names": [
            "Albert Esteve",
            "Iñaki Permanyer",
            "Joaquín Recaño",
            "Antonio López-Gay",
            "Sergi Trias-Llimós",
            "Juan Galeano",
        ],
    },
    {
        "group_id": "barcelona-urban-hub",
        "name": "Barcelona Urban & Spatial Economics Hub (UB / IEB / AQR)",
        "short_name": "Barcelona Urban (UB)",
        "institution_query": "Universitat de Barcelona",
        "country_code": "ES",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["urban_economics", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Institut d'Economia de Barcelona", "Barcelona Institute of Economics"],
        "parent_scoped_patterns": ["IEB", "Urban Economics", "Regional Quantitative Analysis", "AQR"],
        "pi_names": [
            "Jordi Jofre-Monseny",
            "Elisabet Viladecans-Marsal",
            "Miquel-Àngel Garcia-López",
            "Albert Solé-Ollé",
            "Raul Ramos",
            "Josep Perelló",
        ],
    },
    {
        "group_id": "upm-transyt",
        "name": "UPM TRANSyT (Transport Research Centre, Madrid)",
        "short_name": "UPM TRANSyT",
        "institution_query": "Universidad Politécnica de Madrid",
        "country_code": "ES",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "urban_science"],
        "strong_patterns": ["TRANSyT", "Transport Research Centre"],
        "parent_scoped_patterns": ["Transporte", "Urbanismo", "Transport"],
        "pi_names": [
            "Andrés Monzón",
            "Julio Gómez",
            "Rubén Talavera-García",
            "Floridea Di Ciommo",
            "Sara Hernández",
            "María Eugenia López-Lambas",
        ],
    },
    {
        "group_id": "dtu-transport",
        "name": "DTU Copenhagen — Transport, Mobility & Social Data Science",
        "short_name": "DTU Copenhagen",
        "institution_query": "Technical University of Denmark",
        "country_code": "DK",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "complex_systems", "spatial_data_science"],
        "strong_patterns": ["DTU Management", "Copenhagen Center for Social Data Science"],
        "parent_scoped_patterns": ["Transport", "DTU Compute", "Mobility"],
        "pi_names": [
            "Sune Lehmann",
            "Francisco Pereira",
            "Otto Nielsen",
            "Laura Alessandretti",
            "Carlos Azevedo",
            "Jeppe Rich",
        ],
    },
    {
        "group_id": "kth-urban",
        "name": "KTH Royal Institute of Technology — Transport & Urban Studies",
        "short_name": "KTH Urban / Transport",
        "institution_query": "KTH Royal Institute of Technology",
        "country_code": "SE",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["human_mobility", "urban_science", "spatial_data_science"],
        "strong_patterns": ["Urban and Regional Studies", "Transport Planning"],
        "parent_scoped_patterns": ["Transport Science", "Geoinformatics", "Real Estate and Construction Management"],
        "pi_names": [
            "Erik Jenelius",
            "Zhenliang Ma",
            "Haris Koutsopoulos",
            "Mats Wilhelmsson",
            "Yifang Ban",
            "Marcus Adolphson",
        ],
    },
    {
        "group_id": "helsinki-dgl",
        "name": "University of Helsinki Digital Geography Lab",
        "short_name": "Helsinki Digital Geog",
        "institution_query": "University of Helsinki",
        "country_code": "FI",
        "entity_type": "university_lab",
        "region": "Continental Europe",
        "subfields": ["spatial_data_science", "human_mobility", "urban_science"],
        "strong_patterns": ["Digital Geography Lab"],
        "parent_scoped_patterns": ["Department of Geosciences and Geography", "Geosciences and Geography"],
        "pi_names": [
            "Tuuli Toivonen",
            "Henrikki Tenkanen",
            "Olle Järv",
            "Elias Willberg",
            "Christoph Fink",
            "Age Poom",
        ],
    },
    {
        "group_id": "jrc-ghsl",
        "name": "European Commission JRC — Global Human Settlement & Territorial",
        "short_name": "EC JRC (GHSL)",
        "institution_query": "Joint Research Centre",
        "country_code": "IT",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "Continental Europe",
        "subfields": ["spatial_data_science", "urban_science", "demography"],
        "strong_patterns": ["Global Human Settlement", "Joint Research Centre"],
        "parent_scoped_patterns": ["JRC", "GHSL"],
        "pi_names": [
            "Martino Pesaresi",
            "Michele Melchiorri",
            "Sergio Freire",
            "Thomas Kemper",
            "Marcello Schiavina",
            "Fabrizio Natale",
        ],
    },
    {
        "group_id": "vid-iiasa",
        "name": "Vienna Institute of Demography (VID) & IIASA Population",
        "short_name": "VID / IIASA Vienna",
        "institution_query": "International Institute for Applied Systems Analysis",
        "country_code": "AT",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "Continental Europe",
        "subfields": ["demography", "urban_science"],
        "strong_patterns": [
            "Vienna Institute of Demography",
            "Wittgenstein Centre for Demography",
            "International Institute for Applied Systems Analysis",
        ],
        "parent_scoped_patterns": ["IIASA", "VID"],
        "pi_names": [
            "Wolfgang Lutz",
            "Tomáš Sobotka",
            "Raya Muttarak",
            "Anne Goujon",
            "Samir KC",
            "Alexia Prskawetz",
        ],
    },
    {
        "group_id": "nidi-hague",
        "name": "Netherlands Interdisciplinary Demographic Institute (NIDI)",
        "short_name": "NIDI The Hague",
        "institution_query": "Netherlands Interdisciplinary Demographic Institute",
        "country_code": "NL",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "all_works",
        "region": "Continental Europe",
        "subfields": ["demography"],
        "strong_patterns": ["Netherlands Interdisciplinary Demographic Institute", "NIDI-KNAW"],
        "parent_scoped_patterns": ["NIDI"],
        "pi_names": [
            "Helga de Valk",
            "Clara Mulder",
            "Frans Willekens",
            "Aart Liefbroer",
            "Matthijs Kalmijn",
            "Leo van Wissen",
        ],
    },
    {
        "group_id": "ined-paris",
        "name": "INED (Institut National d'Études Démographiques)",
        "short_name": "INED Paris",
        "institution_query": "Institut National d'Études Démographiques",
        "country_code": "FR",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "all_works",
        "region": "Continental Europe",
        "subfields": ["demography", "human_mobility"],
        "strong_patterns": [
            "Institut National d'Études Démographiques",
            "French Institute for Demographic Studies",
        ],
        "parent_scoped_patterns": ["INED"],
        "pi_names": [
            "France Meslé",
            "Laurent Toulemon",
            "Cris Beauchemin",
            "Carlo-Giovanni Camarda",
            "Patrick Simon",
            "Gilles Pison",
        ],
    },

    # ======================== NORTH AMERICA (15) ========================
    {
        "group_id": "mit-senseable",
        "name": "MIT Senseable City Lab",
        "short_name": "MIT Senseable City",
        "institution_query": "Massachusetts Institute of Technology",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_science", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Senseable City Lab", "Senseable City Laboratory"],
        "parent_scoped_patterns": ["Senseable"],
        "pi_names": [
            "Carlo Ratti",
            "Paolo Santi",
            "Fábio Duarte",
            "Simone Mora",
            "Arianna Salazar-Miranda",
            "Waishan Qiu",
        ],
    },
    {
        "group_id": "mit-dusp-cityscience",
        "name": "MIT DUSP & Media Lab City Science",
        "short_name": "MIT DUSP / City Sci",
        "institution_query": "Massachusetts Institute of Technology",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_science", "urban_economics", "human_mobility"],
        "strong_patterns": ["Department of Urban Studies and Planning", "City Science Group"],
        "parent_scoped_patterns": ["DUSP", "City Science", "Civic Data Design Lab", "Sustainable Urbanization Lab"],
        "pi_names": [
            "Jinhua Zhao",
            "Andres Sevtsuk",
            "Siqi Zheng",
            "Kent Larson",
            "Sarah Williams",
            "Albert Saiz",
        ],
    },
    {
        "group_id": "nyu-cusp",
        "name": "NYU Center for Urban Science and Progress (CUSP)",
        "short_name": "NYU CUSP",
        "institution_query": "New York University",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_science", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Center for Urban Science and Progress", "Centre for Urban Science and Progress"],
        "parent_scoped_patterns": ["CUSP"],
        "pi_names": [
            "Stanislav Sobolevsky",
            "Maurizio Porfiri",
            "Constantine Kontokosta",
            "Debra Laefer",
            "Takahiro Yabe",
            "Cláudio Silva",
        ],
    },
    {
        "group_id": "northeastern-netsi",
        "name": "Northeastern University Network Science Institute & MOBS Lab",
        "short_name": "Northeastern NetSI",
        "institution_query": "Northeastern University",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["complex_systems", "human_mobility", "spatial_data_science"],
        "strong_patterns": ["Network Science Institute", "MOBS Lab", "Laboratory for the Modeling of Biological and Socio-technical Systems"],
        "parent_scoped_patterns": ["NetSI"],
        "pi_names": [
            "Alessandro Vespignani",
            "Esteban Moro",
            "Albert-László Barabási",
            "Matteo Chinazzi",
            "Jessica Davis",
            "Brennan Klein",
        ],
    },
    {
        "group_id": "uchicago-csds",
        "name": "UChicago Center for Spatial Data Science (CSDS) & Mansueto Institute",
        "short_name": "UChicago CSDS",
        "institution_query": "University of Chicago",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["spatial_data_science", "urban_science", "complex_systems"],
        "strong_patterns": [
            "Center for Spatial Data Science",
            "Mansueto Institute for Urban Innovation",
        ],
        "parent_scoped_patterns": ["CSDS", "Mansueto"],
        "pi_names": [
            "Luc Anselin",
            "Luís Bettencourt",
            "Marynia Kolak",
            "Julia Koschinsky",
            "Marc Berman",
            "Emily Talen",
        ],
    },
    {
        "group_id": "santa-fe-institute",
        "name": "Santa Fe Institute (Urban Scaling & Complex Systems)",
        "short_name": "Santa Fe Institute",
        "institution_query": "Santa Fe Institute",
        "country_code": "US",
        "entity_type": "standalone_institute",
        "standalone_filter_mode": "topic_filtered",
        "region": "North America",
        "subfields": ["complex_systems", "urban_science"],
        "strong_patterns": ["Santa Fe Institute"],
        "parent_scoped_patterns": ["SFI"],
        "pi_names": [
            "Geoffrey West",
            "Luís Bettencourt",
            "José Lobo",
            "Cristopher Moore",
            "Mirta Galesic",
            "Melanie Moses",
        ],
    },
    {
        "group_id": "ucsb-spatial",
        "name": "UC Santa Barbara Center for Spatial Studies & Geography",
        "short_name": "UCSB Spatial",
        "institution_query": "University of California, Santa Barbara",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["spatial_data_science", "human_mobility"],
        "strong_patterns": ["Center for Spatial Studies", "Center for Spatial Studies and Data Science"],
        "parent_scoped_patterns": ["Department of Geography"],
        "pi_names": [
            "Krzysztof Janowicz",
            "Somayeh Dodge",
            "Konstadinos Goulias",
            "Alan Murray",
            "Trisalyn Nelson",
            "Stuart Sweeney",
        ],
    },
    {
        "group_id": "ucb-iurd",
        "name": "UC Berkeley IURD, HumNet Lab & City and Regional Planning",
        "short_name": "UC Berkeley Urban",
        "institution_query": "University of California, Berkeley",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_science", "human_mobility", "urban_economics"],
        "strong_patterns": ["Institute of Urban and Regional Development"],
        "parent_scoped_patterns": ["IURD", "City and Regional Planning", "D-Lab", "HumNet"],
        "pi_names": [
            "Marta González",
            "Paul Waddell",
            "Joan Walker",
            "Daniel Chatman",
            "Karen Chapple",
            "Solomon Hsiang",
        ],
    },
    {
        "group_id": "harvard-cga-oi",
        "name": "Harvard Center for Geographic Analysis & Opportunity Insights",
        "short_name": "Harvard CGA / OI",
        "institution_query": "Harvard University",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_economics", "spatial_data_science", "demography"],
        "strong_patterns": ["Center for Geographic Analysis", "Opportunity Insights"],
        "parent_scoped_patterns": ["CGA", "Joint Center for Housing Studies"],
        "pi_names": [
            "Raj Chetty",
            "Edward Glaeser",
            "Nathaniel Hendren",
            "Robert Sampson",
            "Wendy Guan",
            "Devika Kakkar",
        ],
    },
    {
        "group_id": "stanford-urban",
        "name": "Stanford Urban Informatics, RegLab & Spatial Economics",
        "short_name": "Stanford Urban",
        "institution_query": "Stanford University",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["spatial_data_science", "urban_economics", "urban_science"],
        "strong_patterns": ["Urban Informatics Lab", "Regulation, Evaluation, and Governance Lab"],
        "parent_scoped_patterns": ["RegLab", "Urban Studies", "Sustainable Urban Systems"],
        "pi_names": [
            "Marshall Burke",
            "Daniel Ho",
            "Rishee Jain",
            "Ram Rajagopal",
            "Rebecca Diamond",
            "Derek Ouyang",
        ],
    },
    {
        "group_id": "asu-sparc",
        "name": "Arizona State University SPARC (Spatial Analysis Research Center)",
        "short_name": "ASU SPARC",
        "institution_query": "Arizona State University",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["spatial_data_science", "urban_science"],
        "strong_patterns": ["Spatial Analysis Research Center"],
        "parent_scoped_patterns": ["SPARC", "School of Geographical Sciences and Urban Planning", "SGSUP"],
        "pi_names": [
            "Stewart Fotheringham",
            "Wenwen Li",
            "Daoqin Tong",
            "Peter Kedron",
            "Deborah Salon",
            "Amy Frazier",
        ],
    },
    {
        "group_id": "utoronto-cities",
        "name": "University of Toronto School of Cities & Mobility",
        "short_name": "U of Toronto Cities",
        "institution_query": "University of Toronto",
        "country_code": "CA",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_science", "human_mobility", "spatial_data_science"],
        "strong_patterns": ["School of Cities", "University of Toronto Transportation Research Institute"],
        "parent_scoped_patterns": ["UTTRI", "Geography and Planning"],
        "pi_names": [
            "Eric Miller",
            "Steven Farber",
            "Daniel Silver",
            "Khandker Habib",
            "Matthew Roorda",
            "Jeff Allen",
        ],
    },
    {
        "group_id": "mcgill-tram",
        "name": "McGill University TRAM & Spatial Data Science",
        "short_name": "McGill TRAM",
        "institution_query": "McGill University",
        "country_code": "CA",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["human_mobility", "urban_science", "spatial_data_science"],
        "strong_patterns": ["Transportation Research at McGill"],
        "parent_scoped_patterns": ["TRAM", "School of Urban Planning", "Department of Geography"],
        "pi_names": [
            "Ahmed El-Geneidy",
            "Kevin Manaugh",
            "Grant McKenzie",
            "Renee Sieber",
            "Lijun Sun",
            "David Wachsmuth",
        ],
    },
    {
        "group_id": "columbia-ciesin",
        "name": "Columbia University CIESIN",
        "short_name": "Columbia CIESIN",
        "institution_query": "Columbia University",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["spatial_data_science", "demography", "urban_science"],
        "strong_patterns": ["Center for International Earth Science Information Network", "CIESIN"],
        "parent_scoped_patterns": ["Earth Institute", "Climate School"],
        "pi_names": [
            "Alex de Sherbinin",
            "Susana Adamo",
            "Gregory Yetman",
            "Kytt MacManus",
            "Robert Chen",
            "Deborah Balk",
        ],
    },
    {
        "group_id": "upenn-urban",
        "name": "UPenn Wharton Real Estate & Weitzman Urban Spatial Analytics (MUSA)",
        "short_name": "UPenn Urban / MUSA",
        "institution_query": "University of Pennsylvania",
        "country_code": "US",
        "entity_type": "university_lab",
        "region": "North America",
        "subfields": ["urban_economics", "spatial_data_science", "urban_science"],
        "strong_patterns": ["Master of Urban Spatial Analytics", "Weitzman School of Design"],
        "parent_scoped_patterns": ["MUSA", "City and Regional Planning", "Real Estate Department"],
        "pi_names": [
            "Gilles Duranton",
            "Jessie Handbury",
            "Fernando Ferreira",
            "Erick Guerra",
            "Allison Lassiter",
            "Michael Fichman",
        ],
    },

    # ======================== ASIA-PACIFIC, LATAM & AFRICA (14) ========================
    {
        "group_id": "nus-ual",
        "name": "NUS Urban Analytics Lab (UAL) & Geography",
        "short_name": "NUS Urban Analytics",
        "institution_query": "National University of Singapore",
        "country_code": "SG",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["spatial_data_science", "urban_science"],
        "strong_patterns": ["Urban Analytics Lab"],
        "parent_scoped_patterns": ["UAL", "Department of Geography", "Department of Architecture", "Real Estate"],
        "pi_names": [
            "Filip Biljecki",
            "Chen-Chieh Feng",
            "Rudi Stouffs",
            "Clayton Miller",
            "Yi-Chen Wang",
            "Martin Berghauser Pont",
        ],
    },
    {
        "group_id": "hku-usi",
        "name": "University of Hong Kong Urban Systems Institute (USI)",
        "short_name": "HKU Urban Systems",
        "institution_query": "University of Hong Kong",
        "country_code": "HK",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["urban_science", "spatial_data_science", "human_mobility"],
        "strong_patterns": ["Urban Systems Institute"],
        "parent_scoped_patterns": ["USI", "Department of Urban Planning and Design", "Department of Geography"],
        "pi_names": [
            "Anthony Yeh",
            "Chris Webster",
            "Peng Gong",
            "Becky Loo",
            "Jiangping Zhou",
            "Shenjing He",
        ],
    },
    {
        "group_id": "cuhk-iseis",
        "name": "CUHK Institute of Space and Earth Information Science (ISEIS)",
        "short_name": "CUHK ISEIS",
        "institution_query": "Chinese University of Hong Kong",
        "country_code": "HK",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["spatial_data_science", "human_mobility", "urban_science"],
        "strong_patterns": ["Institute of Space and Earth Information Science"],
        "parent_scoped_patterns": ["ISEIS", "Geography and Resource Management"],
        "pi_names": [
            "Mei-Po Kwan",
            "Bo Huang",
            "Hui Lin",
            "Sylvia He",
            "Jianfeng Li",
            "Yuanzhi Zhang",
        ],
    },
    {
        "group_id": "pku-urban",
        "name": "Peking University Urban & Environmental Sciences / GeoAI",
        "short_name": "Peking Univ Urban",
        "institution_query": "Peking University",
        "country_code": "CN",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["spatial_data_science", "urban_science", "human_mobility"],
        "strong_patterns": ["College of Urban and Environmental Sciences", "Institute of Remote Sensing and Geographical Information Systems"],
        "parent_scoped_patterns": ["Urban and Environmental Sciences", "Remote Sensing and GIS"],
        "pi_names": [
            "Yu Liu",
            "Yanwei Chai",
            "Canfei He",
            "Pengjun Zhao",
            "Lun Wu",
            "Zhou Huang",
        ],
    },
    {
        "group_id": "tsinghua-urban",
        "name": "Tsinghua University Beijing City Lab & Urban Mobility",
        "short_name": "Tsinghua Urban/BCL",
        "institution_query": "Tsinghua University",
        "country_code": "CN",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["urban_science", "human_mobility", "spatial_data_science"],
        "strong_patterns": ["Beijing City Lab"],
        "parent_scoped_patterns": ["School of Architecture", "Urban Planning", "Department of Earth System Science"],
        "pi_names": [
            "Ying Long",
            "Yong Li",
            "Chaolin Gu",
            "Yang Yue",
            "Jianping Wu",
            "Bing Xu",
        ],
    },
    {
        "group_id": "wuhan-liesmars",
        "name": "Wuhan University LIESMARS",
        "short_name": "Wuhan LIESMARS",
        "institution_query": "Wuhan University",
        "country_code": "CN",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["spatial_data_science", "urban_science"],
        "strong_patterns": [
            "State Key Laboratory of Information Engineering in Surveying, Mapping and Remote Sensing",
            "LIESMARS",
        ],
        "parent_scoped_patterns": ["Surveying, Mapping and Remote Sensing", "School of Resource and Environmental Sciences"],
        "pi_names": [
            "Deren Li",
            "Huayi Wu",
            "Bisheng Yang",
            "Liangpei Zhang",
            "Jianya Gong",
            "Zhenfeng Shao",
        ],
    },
    {
        "group_id": "utokyo-csis",
        "name": "University of Tokyo Center for Spatial Information Science (CSIS)",
        "short_name": "UTokyo CSIS",
        "institution_query": "University of Tokyo",
        "country_code": "JP",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["spatial_data_science", "human_mobility", "urban_science"],
        "strong_patterns": ["Center for Spatial Information Science"],
        "parent_scoped_patterns": ["CSIS", "Department of Urban Engineering"],
        "pi_names": [
            "Ryosuke Shibasaki",
            "Yoshihide Sekimoto",
            "Yasushi Asami",
            "Atsuyuki Okabe",
            "Hiroyuki Miyazaki",
            "Takehiro Kashiyama",
        ],
    },
    {
        "group_id": "unsw-cityfutures",
        "name": "UNSW Sydney City Futures Research Centre",
        "short_name": "UNSW City Futures",
        "institution_query": "UNSW Sydney",
        "country_code": "AU",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["urban_science", "spatial_data_science"],
        "strong_patterns": ["City Futures Research Centre", "City Futures Research Center"],
        "parent_scoped_patterns": ["City Futures", "Built Environment"],
        "pi_names": [
            "Christopher Pettit",
            "Bill Randolph",
            "Hazel Easthope",
            "Hal Pawson",
            "Laurence Troy",
            "Simone Leao",
        ],
    },
    {
        "group_id": "melbourne-aurin",
        "name": "University of Melbourne AURIN & Transport, Health and Urban Design",
        "short_name": "Melbourne AURIN/THUD",
        "institution_query": "University of Melbourne",
        "country_code": "AU",
        "entity_type": "university_lab",
        "region": "Asia-Pacific",
        "subfields": ["urban_science", "spatial_data_science", "human_mobility"],
        "strong_patterns": [
            "Australian Urban Research Infrastructure Network",
            "Transport, Health and Urban Design",
        ],
        "parent_scoped_patterns": ["AURIN", "THUD", "Centre for Spatial Data Infrastructures", "Geomatics"],
        "pi_names": [
            "Mark Stevenson",
            "Stephan Winter",
            "Abbas Rajabifard",
            "Jason Thompson",
            "Kerry Nice",
            "Mohsen Kalantari",
        ],
    },
    {
        "group_id": "uct-acc",
        "name": "University of Cape Town African Centre for Cities (ACC)",
        "short_name": "UCT African Cities",
        "institution_query": "University of Cape Town",
        "country_code": "ZA",
        "entity_type": "university_lab",
        "region": "Africa",
        "subfields": ["urban_science", "demography"],
        "strong_patterns": ["African Centre for Cities", "African Center for Cities"],
        "parent_scoped_patterns": ["ACC", "Environmental and Geographical Science"],
        "pi_names": [
            "Edgar Pieterse",
            "Susan Parnell",
            "Vanessa Watson",
            "Warren Smit",
            "Liza Cirolia",
            "Gareth Haysom",
        ],
    },
    {
        "group_id": "usp-cem",
        "name": "University of São Paulo Center for Metropolitan Studies (CEM)",
        "short_name": "USP CEM São Paulo",
        "institution_query": "Universidade de São Paulo",
        "country_code": "BR",
        "entity_type": "university_lab",
        "region": "Latin America",
        "subfields": ["urban_science", "demography", "spatial_data_science"],
        "strong_patterns": [
            "Center for Metropolitan Studies",
            "Centro de Estudos da Metrópole",
        ],
        "parent_scoped_patterns": ["CEM", "Departamento de Geografia"],
        "pi_names": [
            "Eduardo Marques",
            "Marta Arretche",
            "Renata Bichir",
            "Mariana Giannotti",
            "Haroldo Torres",
            "Flávia Feitosa",
        ],
    },
    {
        "group_id": "puc-chile-cedeus",
        "name": "PUC Chile CEDEUS & Instituto de Estudios Urbanos y Territoriales",
        "short_name": "PUC Chile CEDEUS",
        "institution_query": "Pontificia Universidad Católica de Chile",
        "country_code": "CL",
        "entity_type": "university_lab",
        "region": "Latin America",
        "subfields": ["urban_science", "human_mobility", "spatial_data_science"],
        "strong_patterns": [
            "Centro de Desarrollo Urbano Sustentable",
            "Center for Sustainable Urban Development",
            "Instituto de Estudios Urbanos y Territoriales",
        ],
        "parent_scoped_patterns": ["CEDEUS", "IEUT", "Transport Engineering and Logistics"],
        "pi_names": [
            "Juan Carlos Muñoz",
            "Ricardo Hurtubia",
            "Luis Fuentes",
            "Arturo Orellana",
            "Carolina Rojas",
            "Giovanni Vecchio",
        ],
    },
    {
        "group_id": "colmex-cedua",
        "name": "El Colegio de México — CEDUA (Demographic & Urban Studies)",
        "short_name": "Colmex CEDUA",
        "institution_query": "El Colegio de México",
        "country_code": "MX",
        "entity_type": "university_lab",
        "region": "Latin America",
        "subfields": ["demography", "urban_science"],
        "strong_patterns": [
            "Centro de Estudios Demográficos, Urbanos y Ambientales",
            "Center for Demographic, Urban and Environmental Studies",
        ],
        "parent_scoped_patterns": ["CEDUA"],
        "pi_names": [
            "Silvia Giorguli",
            "Víctor Manuel García Guerrero",
            "Landy Sánchez Peña",
            "Jaime Sobrino",
            "Vicente Ugalde",
            "Clara Salazar",
        ],
    },
    {
        "group_id": "unam-igg",
        "name": "UNAM Instituto de Geografía (Mexico City)",
        "short_name": "UNAM Geografía",
        "institution_query": "Universidad Nacional Autónoma de México",
        "country_code": "MX",
        "entity_type": "university_lab",
        "region": "Latin America",
        "subfields": ["spatial_data_science", "urban_science", "human_mobility"],
        "strong_patterns": ["Instituto de Geografía"],
        "parent_scoped_patterns": ["Geografía"],
        "pi_names": [
            "Manuel Suárez Lastra",
            "Adrián Guillermo Aguilar",
            "Javier Delgado Campos",
            "José María Casado Izquierdo",
            "Jean-François Mas",
            "Carlos Garrocho",
        ],
    },
]

# Verified ROR overrides where ROR search can be ambiguous (e.g. JRC has multiple European sites)
ROR_HINTS: dict[str, str] = {
    "jrc-ghsl": "https://ror.org/02qezmz13",       # Joint Research Centre (Ispra)
    "cnrs-geocites": "https://ror.org/05yqfzf35",   # UMR Géographie-cités (Paris/Aubervilliers)
    "ced-barcelona": "https://ror.org/0433y0e28",   # Centre d'Estudis Demogràfics
    "ifisc-palma": "https://ror.org/01f075290",     # IFISC (CSIC-UIB)
    "csh-vienna": "https://ror.org/018281k62",      # Complexity Science Hub Vienna
    "cnr-isti-kdd": "https://ror.org/05kacka20",    # ISTI-CNR Pisa
    "isi-turin": "https://ror.org/00te2x188",       # Institute for Scientific Interchange (Turin)
    "nidi-hague": "https://ror.org/02499s189",      # NIDI The Hague
    "ined-paris": "https://ror.org/0102wse16",      # INED Paris
    "utokyo-csis": "https://ror.org/057zh3y96",     # The University of Tokyo
}

FALLBACK_GEO: dict[str, tuple[str, float, float]] = {
    "csh-vienna": ("Vienna", 48.2082, 16.3738),
    "cnrs-geocites": ("Paris", 48.8566, 2.3522),
    "ced-barcelona": ("Bellaterra", 41.5007, 2.1070),
    "ifisc-palma": ("Palma", 39.6380, 2.6468),
    "jrc-ghsl": ("Ispra", 45.8090, 8.6270),
    "turing-urban": ("London", 51.5299, -0.1277),
}


def norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9\s]", " ", s.lower())
    return re.sub(r"\s+", " ", s).strip()


def split_person_name(name: str) -> tuple[str, str]:
    parts = name.strip().split()
    if len(parts) == 1:
        return parts[0], parts[0]
    # Handle particles like "van Ham", "de Valk", "Le Galès", "da Fonseca"
    particles = {"van", "von", "de", "del", "da", "do", "dos", "le", "la", "te", "di", "du", "der", "den"}
    if len(parts) >= 3 and parts[-2].lower() in particles:
        return " ".join(parts[:-2]), " ".join(parts[-2:])
    return parts[0], parts[-1]


def resolve_ror_institution(
    client: OpenAlexClient,
    group_id: str,
    query: str,
    country_code: str,
) -> dict[str, Any]:
    """Resolve exact OpenAlex institution via ROR v2 + zero-credit OpenAlex singleton."""
    ror_url = ROR_HINTS.get(group_id)
    if ror_url:
        oa_inst = client.get(f"institutions/{ror_url}")
        if oa_inst and oa_inst.get("id"):
            return oa_inst

    # Search ROR v2 API (free, no OpenAlex credits!)
    ror_data = client.get_external_json(
        f"{ROR_BASE}/organizations",
        {"query": query},
    )
    items = ror_data.get("items") or []
    q_norm = norm_text(query)

    def score_ror(item: dict[str, Any]) -> tuple[int, int, int]:
        names = [norm_text(n.get("value", "")) for n in (item.get("names") or [])]
        exact = 2 if q_norm in names else (1 if any(q_norm in n for n in names) else 0)
        locs = item.get("locations") or []
        cc_match = 1 if any((loc.get("geonames_details") or {}).get("country_code") == country_code for loc in locs) else 0
        is_edu_or_fac = 1 if any(t in (item.get("types") or []) for t in ("education", "facility", "nonprofit", "government")) else 0
        return (exact, cc_match, is_edu_or_fac)

    items.sort(key=score_ror, reverse=True)
    for item in items[:5]:
        rid = item.get("id")
        if not rid:
            continue
        oa_inst = client.get(f"institutions/{rid}")
        if oa_inst and oa_inst.get("id"):
            return oa_inst

    raise RuntimeError(f"Could not resolve institution via ROR+OpenAlex: {group_id} ({query})")


def resolve_author_via_orcid(
    client: OpenAlexClient,
    name: str,
    inst_name: str,
    inst_id: str,
) -> dict[str, Any] | None:
    """Resolve PI via free ORCID v3 expanded-search -> zero-credit OpenAlex singleton."""
    given, family = split_person_name(name)
    given_ascii = unicodedata.normalize("NFKD", given).encode("ascii", "ignore").decode("ascii")
    family_ascii = unicodedata.normalize("NFKD", family).encode("ascii", "ignore").decode("ascii")
    inst_short = inst_name.split(",")[0].replace('"', "").strip()

    # Try 1: given + family + institution affiliation
    queries = [
        f'given-names:{given_ascii} AND family-name:{family_ascii} AND affiliation-org-name:"{inst_short}"',
        f"given-names:{given_ascii} AND family-name:{family_ascii}",
    ]
    candidates: list[dict[str, Any]] = []
    seen_orcids: set[str] = set()

    for q_idx, q in enumerate(queries):
        data = client.get_external_json(
            f"{ORCID_BASE}/expanded-search/",
            {"q": q, "rows": 6},
            min_interval=0.08,
        )
        rows = data.get("expanded-result") or []
        for row in rows:
            oid = row.get("orcid-id")
            if not oid or oid in seen_orcids:
                continue
            seen_orcids.add(oid)
            # Zero-credit OpenAlex singleton lookup by ORCID!
            oa_author = client.get(f"authors/https://orcid.org/{oid}")
            if not oa_author or not oa_author.get("id"):
                continue
            # Check if institution matches any affiliation
            aff_ids = {
                strip_openalex_prefix((a.get("institution") or {}).get("id"))
                for a in (oa_author.get("affiliations") or [])
            }
            lki_ids = {
                strip_openalex_prefix(x.get("id"))
                for x in (oa_author.get("last_known_institutions") or [])
            }
            verified_via_inst = (inst_id in aff_ids) or (inst_id in lki_ids)
            works_count = int(oa_author.get("works_count") or 0)
            cited = int(oa_author.get("cited_by_count") or 0)
            if works_count < 3:
                continue
            candidates.append(
                {
                    "author_id": strip_openalex_prefix(oa_author["id"]),
                    "orcid": f"https://orcid.org/{oid}",
                    "name": oa_author.get("display_name"),
                    "query_name": name,
                    "works_count": works_count,
                    "cited_by_count": cited,
                    "h_index": int((oa_author.get("summary_stats") or {}).get("h_index") or 0),
                    "verified_via_inst": verified_via_inst,
                    "last_known_inst_ids": [x for x in lki_ids if x],
                }
            )
        # If we already found an institution-verified candidate in Try 1, stop!
        if any(c["verified_via_inst"] for c in candidates):
            break
        if q_idx == 0 and len(candidates) >= 3:
            break

    if not candidates:
        return None

    # Prefer institution-verified candidates, then highest citations
    candidates.sort(key=lambda c: (c["verified_via_inst"], c["cited_by_count"]), reverse=True)
    best = candidates[0]
    # If NOT verified via inst, require substantial scholarly footprint (>150 citations) to avoid wrong namesake
    if not best["verified_via_inst"] and best["cited_by_count"] < 150:
        return None
    return best


def main() -> None:
    client = OpenAlexClient(min_interval=0.10)
    out_dir = ensure_data_dir()
    out_path = out_dir / "registry_verified.json"

    print(f"[1/2] Live-verifying {len(CORE_JOURNALS_SPEC)} core journals via OpenAlex singletons (0 credits)...", flush=True)
    verified_journals: list[dict[str, Any]] = []
    total_journal_works = 0
    for jspec in CORE_JOURNALS_SPEC:
        src = client.get(f"sources/{jspec['source_id']}")
        if not src or not src.get("id"):
            raise RuntimeError(f"Failed to verify source singleton: {jspec['source_id']}")
        cnt = jspec["works_2018_2026_count"]
        total_journal_works += cnt
        j = {
            "source_id": strip_openalex_prefix(src["id"]),
            "display_name": src.get("display_name"),
            "requested_name": jspec["name"],
            "pillar": jspec["pillar"],
            "issn_l": src.get("issn_l"),
            "host_organization_name": src.get("host_organization_name"),
            "works_count_total": int(src.get("works_count") or 0),
            "cited_by_count_total": int(src.get("cited_by_count") or 0),
            "works_2018_2026_count": cnt,
        }
        verified_journals.append(j)
        print(
            f"  [OK] {j['source_id']:12s} | {j['display_name'][:52]:52s} | "
            f"2018-26: {cnt:5d} | pillar={j['pillar']}",
            flush=True,
        )
    print(f"  => Total works across {len(verified_journals)} journals (2018-2026): {total_journal_works:,}\n", flush=True)

    print(f"[2/2] Live-verifying {len(GROUPS_SPEC)} global research groups & flagship PIs (ROR + ORCID + OA singletons, 0 OA credits)...", flush=True)
    verified_groups: list[dict[str, Any]] = []
    for idx, gspec in enumerate(GROUPS_SPEC, 1):
        inst = resolve_ror_institution(
            client,
            gspec["group_id"],
            gspec["institution_query"],
            gspec["country_code"],
        )
        inst_id = strip_openalex_prefix(inst["id"])
        inst_display = inst.get("display_name") or gspec["institution_query"]
        geo = inst.get("geo") or {}
        lat = geo.get("latitude")
        lon = geo.get("longitude")
        city = geo.get("city")
        cc = geo.get("country_code") or inst.get("country_code") or gspec["country_code"]

        if (lat is None or lon is None) and gspec["group_id"] in FALLBACK_GEO:
            fb_city, fb_lat, fb_lon = FALLBACK_GEO[gspec["group_id"]]
            city = city or fb_city
            lat = fb_lat
            lon = fb_lon

        resolved_pis: list[dict[str, Any]] = []
        seen_aids: set[str] = set()
        for pname in gspec["pi_names"]:
            a = resolve_author_via_orcid(client, pname, inst_display, inst_id)
            if a and a["author_id"] not in seen_aids:
                seen_aids.add(a["author_id"])
                resolved_pis.append(a)

        inst_verified_count = sum(1 for a in resolved_pis if a["verified_via_inst"])
        is_standalone = gspec["entity_type"] == "standalone_institute"

        group_record = {
            "group_id": gspec["group_id"],
            "name": gspec["name"],
            "short_name": gspec["short_name"],
            "institution_name": inst_display,
            "entity_type": gspec["entity_type"],
            "standalone_filter_mode": gspec.get("standalone_filter_mode") if is_standalone else None,
            "region": gspec["region"],
            "subfields": gspec["subfields"],
            "openalex_inst_id": inst_id if is_standalone else None,
            "parent_inst_id": inst_id,
            "ror": inst.get("ror"),
            "city": city,
            "country_code": cc,
            "lat": lat,
            "lon": lon,
            "inst_works_count": int(inst.get("works_count") or 0),
            "strong_patterns": gspec["strong_patterns"],
            "parent_scoped_patterns": gspec["parent_scoped_patterns"],
            "affiliation_patterns": gspec["strong_patterns"] + gspec["parent_scoped_patterns"],
            "verified_authors": resolved_pis,
        }
        verified_groups.append(group_record)
        print(
            f"  [{idx:02d}/{len(GROUPS_SPEC)}] {gspec['group_id']:22s} | {inst_id:12s} | "
            f"{(city or '?')[:14]:14s} ({cc}) | PIs={len(resolved_pis)} ({inst_verified_count} inst-ok) | OA_credits={client.credits_used}",
            flush=True,
        )

    payload = {
        "generated_at": datetime.now(UTC).isoformat(),
        "total_openalex_requests": client.request_count,
        "total_openalex_credits_used": client.credits_used,
        "summary": {
            "n_journals": len(verified_journals),
            "total_journal_works_2018_2026": total_journal_works,
            "n_groups": len(verified_groups),
            "n_standalone_institutes": sum(1 for g in verified_groups if g["entity_type"] == "standalone_institute"),
            "n_university_labs": sum(1 for g in verified_groups if g["entity_type"] == "university_lab"),
            "total_verified_authors": sum(len(g["verified_authors"]) for g in verified_groups),
            "total_inst_verified_authors": sum(
                sum(1 for a in g["verified_authors"] if a["verified_via_inst"])
                for g in verified_groups
            ),
            "regions": {
                reg: sum(1 for g in verified_groups if g["region"] == reg)
                for reg in sorted({g["region"] for g in verified_groups})
            },
        },
        "core_journals": verified_journals,
        "groups": verified_groups,
    }

    out_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"\nSaved verified registry to {out_path} "
        f"(OA requests={client.request_count}, OA credits used={client.credits_used}).",
        flush=True,
    )


if __name__ == "__main__":
    main()

import type { Position } from "@/lib/types";

/**
 * Curated WC 2026 player tiers within each position (earlier = higher draft value).
 * Unlisted players rank below all listed stars.
 */
const POSITION_STARS: Record<Position, string[]> = {
  GK: [
    "Emiliano Martínez",
    "Alisson",
    "Manuel Neuer",
    "Gianluigi Donnarumma",
    "Jordan Pickford",
    "Thibaut Courtois",
    "Emiliano Martínez",
    "Ederson",
    "Yann Sommer",
  ],
  DEF: [
    "Virgil van Dijk",
    "William Saliba",
    "Achraf Hakimi",
    "Marquinhos",
    "Rúben Dias",
    "Theo Hernández",
    "João Cancelo",
    "Cristian Romero",
    "Antonio Rüdiger",
    "Kyle Walker",
    "Andrew Robertson",
  ],
  MID: [
    "Rodri",
    "Jude Bellingham",
    "Jamal Musiala",
    "Florian Wirtz",
    "Bruno Fernandes",
    "Pedri",
    "Bernardo Silva",
    "Federico Valverde",
    "Declan Rice",
    "Luka Modrić",
    "Kevin De Bruyne",
    "Takefusa Kubo",
    "Bukayo Saka",
  ],
  FWD: [
    "Kylian Mbappé",
    "Erling Haaland",
    "Vinícius Jr.",
    "Lionel Messi",
    "Harry Kane",
    "Cristiano Ronaldo",
    "Lautaro Martínez",
    "Antoine Griezmann",
    "Christian Pulisic",
    "Memphis Depay",
    "Álvaro Morata",
    "Hirving Lozano",
    "Bukayo Saka",
  ],
};

const NATION_RANK: string[] = [
  "ESP", "ARG", "FRA", "ENG", "BRA", "POR", "GER", "NED", "BEL", "ITA",
  "URU", "COL", "MEX", "USA", "CRO", "MAR", "JPN", "SUI", "DEN", "AUT",
  "KOR", "ECU", "SEN", "TUR", "UKR", "POL", "CZE", "NOR", "SWE", "CAN",
  "AUS", "PAR", "PER", "CHI", "CRC", "PAN", "WAL", "SCO", "SRB", "HUN",
  "ALG", "EGY", "NGA", "CMR", "GHA", "TUN", "IRN", "QAT", "KSA", "UZB",
];

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function rankForPlayer(name: string, position: Position): number {
  const stars = POSITION_STARS[position];
  const normalized = normalizeName(name);
  for (let i = 0; i < stars.length; i++) {
    const star = normalizeName(stars[i]);
    if (normalized === star || normalized.includes(star) || star.includes(normalized)) {
      return i + 1;
    }
  }
  return 500 + normalized.charCodeAt(0);
}

export function rankForNation(fifaCode: string): number {
  const idx = NATION_RANK.indexOf(fifaCode.toUpperCase());
  return idx >= 0 ? idx + 1 : 900;
}

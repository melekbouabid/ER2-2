// Numéros de téléphone multi-pays.
// Le client choisit son pays dans une liste ; la Tunisie garde sa règle stricte
// (8 chiffres commençant par 9, 4, 2 ou 5), les autres pays sont validés sur la
// longueur. Pour ajouter un pays : une ligne dans PHONE_COUNTRIES (et rien
// d'autre — le backend accepte tout numéro international valide).
export const PHONE_COUNTRIES = [
  { code: 'TN', name: 'Tunisie', flag: '🇹🇳', dialCode: '+216', minLength: 8, maxLength: 8, validFirstDigits: ['9', '4', '2', '5'] },
  { code: 'DZ', name: 'Algérie', flag: '🇩🇿', dialCode: '+213', minLength: 9, maxLength: 9 },
  { code: 'MA', name: 'Maroc', flag: '🇲🇦', dialCode: '+212', minLength: 9, maxLength: 9 },
  { code: 'LY', name: 'Libye', flag: '🇱🇾', dialCode: '+218', minLength: 8, maxLength: 9 },
  { code: 'EG', name: 'Égypte', flag: '🇪🇬', dialCode: '+20', minLength: 9, maxLength: 10 },
  { code: 'FR', name: 'France', flag: '🇫🇷', dialCode: '+33', minLength: 9, maxLength: 9 },
  { code: 'BE', name: 'Belgique', flag: '🇧🇪', dialCode: '+32', minLength: 8, maxLength: 9 },
  { code: 'CH', name: 'Suisse', flag: '🇨🇭', dialCode: '+41', minLength: 9, maxLength: 9 },
  { code: 'DE', name: 'Allemagne', flag: '🇩🇪', dialCode: '+49', minLength: 9, maxLength: 11 },
  { code: 'IT', name: 'Italie', flag: '🇮🇹', dialCode: '+39', minLength: 9, maxLength: 10 },
  { code: 'ES', name: 'Espagne', flag: '🇪🇸', dialCode: '+34', minLength: 9, maxLength: 9 },
  { code: 'GB', name: 'Royaume-Uni', flag: '🇬🇧', dialCode: '+44', minLength: 10, maxLength: 10 },
  { code: 'US', name: 'États-Unis / Canada', flag: '🇺🇸', dialCode: '+1', minLength: 10, maxLength: 10 },
  { code: 'TR', name: 'Turquie', flag: '🇹🇷', dialCode: '+90', minLength: 10, maxLength: 10 },
  { code: 'AE', name: 'Émirats arabes unis', flag: '🇦🇪', dialCode: '+971', minLength: 8, maxLength: 9 },
  { code: 'SA', name: 'Arabie saoudite', flag: '🇸🇦', dialCode: '+966', minLength: 8, maxLength: 9 },
  { code: 'QA', name: 'Qatar', flag: '🇶🇦', dialCode: '+974', minLength: 8, maxLength: 8 }
]

export const DEFAULT_COUNTRY_CODE = 'TN'

export function getCountry(code) {
  return PHONE_COUNTRIES.find(c => c.code === code) || PHONE_COUNTRIES[0]
}

// Rétro-compatibilité : le pays par défaut reste la Tunisie.
export const PHONE_COUNTRY = getCountry(DEFAULT_COUNTRY_CODE)

// Normalise la saisie locale : chiffres uniquement ; hors Tunisie, le 0 de tête
// habituel (ex. 06 12 34 56 78 en France) est retiré avant validation/stockage.
export function normalizeLocalPhone(value, country = PHONE_COUNTRY) {
  let digits = String(value || '').replace(/\D/g, '')
  if (country.code !== 'TN') digits = digits.replace(/^0+/, '')
  return digits
}

// Vérifie un numéro local pour le pays choisi.
export function isValidLocalPhone(value, country = PHONE_COUNTRY) {
  const digits = normalizeLocalPhone(value, country)
  if (!digits) return false
  if (digits.length < country.minLength || digits.length > country.maxLength) return false
  if (country.validFirstDigits && !country.validFirstDigits.includes(digits[0])) return false
  return true
}

// Convertit le numéro local en format international enregistré (+21691234567).
export function toInternationalPhone(value, country = PHONE_COUNTRY) {
  return country.dialCode + normalizeLocalPhone(value, country)
}

// Message d'erreur pour un numéro invalide — volontairement court.
export function phoneErrorMessage(lang) {
  return lang === 'en' ? 'Please enter a valid phone number' : 'Veuillez saisir un numéro valide'
}

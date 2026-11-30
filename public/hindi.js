// Hindi uses distinct word forms throughout the first hundred numbers.
const words = (
  'शून्य एक दो तीन चार पाँच छह सात आठ नौ ' +
  'दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस ' +
  'बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस ' +
  'तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस ' +
  'चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास ' +
  'पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ ' +
  'साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर ' +
  'सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्नासी ' +
  'अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी ' +
  'नब्बे इक्यानवे बानवे तिरानवे चौरानवे पंचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे'
).normalize('NFC').split(' ')

function integerWords(value) {
  if (value < 100) return words[value]
  for (const [scale, unit] of [[10000000, 'करोड़'], [100000, 'लाख'], [1000, 'हज़ार'], [100, 'सौ']]) {
    if (value >= scale) {
      const remainder = value % scale
      return integerWords(Math.floor(value / scale)) + ' ' + unit + (remainder ? ' ' + integerWords(remainder) : '')
    }
  }
}

export function hindiSpeech(text) {
  return text.replace(/[०-९]/gu, digit => String(digit.charCodeAt(0) - 2406))
    .replace(/(₹\s*)?(\d+(?:,\d+)*)(?:\.(\d+))?/gu, (original, rupees, grouped, fraction) => {
      const amount = Number(grouped.replaceAll(',', ''))
      if (!Number.isSafeInteger(amount)) return original
      const whole = integerWords(amount)
      if (!rupees) return whole + (fraction ? ' दशमलव ' + [...fraction].map(d => words[Number(d)]).join(' ') : '')
      const paise = Number((fraction || '').padEnd(2, '0'))
      return whole + (amount === 1 ? ' रुपया' : ' रुपये') + (paise ? ' और ' + integerWords(paise) + (paise === 1 ? ' पैसा' : ' पैसे') : '')
    })
}

// Only convert number words directly before an amount scale or named month.
const wordValues = new Map(words.map((word, value) => [word, value]))
const withUnit = new RegExp('(?<![\\p{L}\\p{M}])(' + words.join('|') +
  ')(?=\\s+(?:हज़ार|हजार|लाख|दिन|रुपये|रुपए|जनवरी|फ़रवरी|फरवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्तूबर|अक्टूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर)(?![\\p{L}\\p{M}]))', 'gu')
export const hindiQuantityDigits = text => text.replace(withUnit, word => String(wordValues.get(word)))

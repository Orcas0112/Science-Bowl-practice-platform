/**
 * Full answers written out by hand, for the official keys whose accepted words cover only one part of the answer
 * ("accept: 5½ for the mean") or whose brackets hold a second form. The key text is exactly as in questions.json.
 */
export const FULL_ANSWERS: Record<string, string[]> = {
  "Sum = 3; product = –7/4 (accept: –1¾, –1.75)": ["sum = 3; product = -1¾", "sum = 3; product = -1.75", "3 and -7/4", "3 and -1¾", "3 and -1.75"],
  "5.5 and 6 (accept: 5½ or 11/2 for the mean)": ["5½ and 6", "5 1/2 and 6", "11/2 and 6"],
  "6 and 6.5 (accept: 6½ or 13/2 for median)": ["6 and 6½", "6 and 6 1/2", "6 and 13/2"],
  "Slope = 5/2 and y-intercept = 28 (accept for slope: 2½, 2.5)": ["slope = 2½ and y-intercept = 28", "slope = 2.5 and y-intercept = 28", "5/2 and 28", "2½ and 28", "2.5 and 28"],
  "Oil and natural gas (accept: petroleum for oil, methane for natural gas)": ["petroleum and natural gas", "oil and methane", "petroleum and methane"],
  "Carbon dioxide and water (accept in any order; accept: CO₂ for carbon dioxide and H₂O for water)": [
    "water and carbon dioxide", "CO₂ and H₂O", "H₂O and CO₂", "CO₂ and water", "water and CO₂", "carbon dioxide and H₂O", "H₂O and carbon dioxide",
  ],
  "Before = first quarter, after = full (accept: full moon for after)": ["before = first quarter, after = full moon", "first quarter and full", "first quarter and full moon"],
  "Radius 2√10, center (–5, 2) (accept: x = –5 and y = 2 for center)": ["radius 2√10, center x = -5 and y = 2"],
  "−1/2 or 2 (must give both answers; accept −0.5 for −1/2)": ["-0.5 or 2", "-0.5 and 2", "-0.5, 2"],
  "Alkane (ethane) and alkene (ethylene)": ["alkane and alkene"],
  "Doppler (effect)": ["Doppler", "Doppler effect"],
  "Mycorrhiza (mycorrhizae)": ["mycorrhiza", "mycorrhizae"],
  "0 (zero)": ["0"],
  "1s²2s²2p¹": ["1s² 2s² 2p¹"],
  "304₆ (three-zero-four)": ["304₆", "304"],
  "2 times the cube root of 90 (2∛90)": ["2∛90"],
  "Cube root of 2 (∛2)": ["∛2"],
  "5π√61 (accept any order of factors)": ["5√61π", "π5√61", "π√61 × 5", "√61π × 5", "√61 × 5π"],
};

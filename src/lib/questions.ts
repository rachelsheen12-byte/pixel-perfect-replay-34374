export type Question = {
  id: number;
  text: string;
  topic: string;
  options: string[];
  /** numeric position per option for distance; defaults to index */
  values?: number[];
  critical?: boolean;
  /** options are categories, not a scale: any different answer is a "talk" topic */
  nominal?: boolean;
  /** more than one option may be chosen */
  multi?: boolean;
  /** the player may skip this question */
  optional?: boolean;
  /** health/emotional: never scored, shown to the other side only with consent */
  private?: boolean;
};

export type Round = {
  number: number;
  title: string;
  intro?: string;
  outro?: string;
  questions: Question[];
};

/** A single option index, several indexes (multi), SKIPPED, or NOT_SHARED (hidden by the other side). */
export type Answer = number | number[];
export const SKIPPED = -1;
export const NOT_SHARED = -2;
const DECLINE = "מעדיף לא לענות";

const q = (
  id: number,
  text: string,
  topic: string,
  options: string[],
  extra: Partial<Question> = {},
): Question => ({ id, text, topic, options, ...extra });

const YES_NO = ["כן", "לא"];

/** The 30-question set (v2); kept so games played on it still open correctly. */
export const V2_ROUNDS: Round[] = [
  {
    number: 1,
    title: "דייטים, זוגיות ואהבה",
    intro: "בחרו את התשובה שהכי מתארת אתכם. אין תשובות נכונות או לא נכונות. המטרה היא להכיר באמת, עוד לפני שנפגשים.",
    questions: [
      q(1, "מי לדעתך צריך לשלם בדייט הראשון?", "מי משלם בדייט הראשון", ["הגבר משלם", "האישה משלמת", "חצי־חצי", "מי שהזמין משלם", "מחליטים יחד"], { nominal: true }),
      q(2, "איזה קשר אתה מחפש כרגע?", "סוג הקשר", ["זוגיות רצינית עם כוונה לחיים משותפים", "זוגיות רצינית, אבל בלי לחץ", "קשר קליל ולא מחייב", "חברות ובילויים, ונראה לאן זה מתקדם", "עדיין לא החלטתי"], { values: [0, 1, 3, 2, 1.5], critical: true }),
      q(3, "מהי תפיסת הזוגיות שלך?", "תפיסת הזוגיות", ["זוגיות מונוגמית ובלעדית", "זוגיות פתוחה בהסכמה", "פוליאמוריה", "עדיין בוחן מה מתאים לי"], { values: [0, 2, 3, 1], critical: true }),
      q(4, "בזוגיות, מה יותר מאפיין אותך?", "לפנק ולהתפנק", ["אוהב לפנק ולתת", "אוהב להתפנק ולקבל", "אוהב לפנק ולהתפנק במידה שווה", "פחות מתחבר למחוות של פינוק"], { nominal: true }),
    ],
  },
  {
    number: 2,
    title: "עבודה, כסף ועצמאות",
    questions: [
      q(5, "באילו שעות אתה עובד בדרך כלל?", "שעות עבודה", ["בעיקר בשעות היום", "בעיקר בשעות הלילה", "במשמרות משתנות", "שעות גמישות ללא סדר יום קבוע", "אינני עובד כרגע"], { nominal: true }),
      q(6, "האם אתה עצמאי או שכיר?", "עצמאי או שכיר", ["עצמאי", "שכיר", "גם עצמאי וגם שכיר", "לא עובד כרגע"], { nominal: true }),
      q(7, "העבודה שלך בעיקר:", "סוג העבודה", ["פיזית", "מנטלית / משרדית", "משלבת עבודה פיזית ומנטלית", "לא עובד כרגע"], { nominal: true }),
      q(8, "מהי ההשכלה שלך?", "השכלה", ["השכלה תיכונית", "הכשרה מקצועית או תעודה", "תואר ראשון", "תואר שני ומעלה", "אוטודידקט – לומד בעיקר בעצמי", "אחר"], { multi: true }),
      q(9, "מה מצבך הכלכלי כיום?", "מצב כלכלי", ["יש לי חסכונות ואין לי חובות", "יש לי גם חסכונות וגם חובות", "אין לי חסכונות ואין לי חובות", "יש לי חובות וללא חסכונות", DECLINE], { nominal: true, optional: true }),
      q(10, "מהי הכנסתך החודשית האישית נטו?", "הכנסה חודשית", ["פחות מ־10,000 ₪", "10,000 ₪ עד 15,000 ₪", "מעל 15,000 ₪", DECLINE], { optional: true }),
      q(11, "האם יש לך רכב?", "רכב", ["אין לי רכב", "כן, רכב חדש יחסית, עד 3 שנים", "כן, רכב בן 3 עד 10 שנים", "כן, רכב בן יותר מ־10 שנים"], { nominal: true }),
      q(12, "זכית ב־10 מיליון ₪ בלוטו. מה תעשה קודם?", "זכייה בלוטו", ["אקנה בית", "אשקיע את הכסף", "אעזוב את העבודה ואטייל בעולם", "אעזור למשפחה ולחברים", "אפתח עסק או אגשים חלום", "אשלב כמה מהאפשרויות"], { nominal: true }),
      q(13, "מהו מקור ההכנסה שלך?", "מקור הכנסה", ["תלוי בהכנסה מעבודה בלבד", "יש לי הכנסה מעבודה וגם הכנסה פסיבית", "יש לי הכנסה פסיבית שמאפשרת לי לא לעבוד"]),
    ],
  },
  {
    number: 3,
    title: "ילדים ומשפחה",
    questions: [
      q(14, "האם יש לך ילדים?", "ילדים קיימים", ["אין לי ילדים", "כן, ילד אחד", "כן, שני ילדים", "כן, שלושה ילדים או יותר"]),
      q(15, "האם אתה רוצה ילדים בעתיד?", "ילדים בעתיד", ["כן, בהחלט", "אולי, תלוי בבת הזוג ובנסיבות", "לא, אינני רוצה ילדים", "כבר יש לי ילדים ואינני רוצה נוספים", "עדיין לא החלטתי"], { values: [0, 1.5, 3, 3, 1.5], critical: true }),
    ],
  },
  {
    number: 4,
    title: "אורח חיים והרגלים",
    questions: [
      q(16, "האם אתה עושה ספורט?", "ספורט", ["כמעט כל יום", "3–4 פעמים בשבוע", "פעם או פעמיים בשבוע", "לעיתים רחוקות", "בכלל לא"]),
      q(17, "עד כמה אתה מקפיד על תזונה?", "תזונה", ["מקפיד מאוד על תזונה בריאה", "משתדל לאכול בריא רוב הזמן", "אוכל מה שבא לי, עם קצת מודעות", "לא מייחס חשיבות מיוחדת לתזונה"]),
      q(18, "האם אתה מעשן?", "עישון", ["לא, מעולם לא עישנתי", "לא, הפסקתי לעשן", "כן, מדי פעם", "כן, באופן קבוע"], { values: [0, 0, 2, 3], critical: true }),
      q(19, "האם אתה שותה אלכוהול?", "אלכוהול", ["בכלל לא", "באירועים מיוחדים בלבד", "מדי פעם, בבילויים", "כמה פעמים בשבוע", "כמעט בכל יום"]),
      q(20, "האם אתה משתמש בסמים, כולל קנאביס (וויד)?", "סמים וקנאביס", YES_NO, { values: [0, 2], critical: true, optional: true }),
      q(21, "האם אתה אוהב לבשל?", "בישול", YES_NO, { nominal: true }),
      q(22, "האם יש לך תחביב קבוע?", "תחביב קבוע", YES_NO, { nominal: true }),
      q(23, "האם יש לך קעקועים?", "קעקועים", YES_NO, { nominal: true }),
    ],
  },
  {
    number: 5,
    title: "בריאות ורווחה אישית",
    questions: [
      q(24, "האם יש לך בעיות בריאותיות?", "בריאות", ["לא, אני בריא בדרך כלל", "יש לי חריגות קלות בבדיקות דם", "כן, יש לי בעיות בריאותיות"], { optional: true, private: true }),
      q(25, "האם אתה מתמודד עם קשיים נפשיים או רגשיים?", "רווחה רגשית", ["לא", "לעיתים, בעיקר בעקבות המצב והתקופה", "כן, אני מתמודד עם קשיים נפשיים או רגשיים"], { optional: true, private: true }),
    ],
  },
  {
    number: 6,
    title: "השקפות ובילויים",
    questions: [
      q(26, "איך אתה מגדיר את עצמך מבחינה דתית?", "דת ומסורת", ["חילוני", "מסורתי", "דתי", "חרדי", "אחר"], { values: [0, 1, 2, 3, 1] }),
      q(27, "מה ההשקפה הפוליטית שלך?", "פוליטיקה", ["שמאל", "מרכז", "ימין", "לא מתעניין בפוליטיקה", DECLINE], { nominal: true, optional: true }),
      q(28, "מה היחס שלך לחיות מחמד?", "חיות מחמד", ["יש לי חיית מחמד", "אין לי, אבל אוהב חיות", "מעדיף בלי חיות בבית", "אלרגי לחיות"], { values: [0, 1, 2, 3] }),
      q(29, "איך אתה הכי אוהב לבלות?", "סגנון בילוי", ["מסיבות ומועדונים", "מסעדות ובתי קפה", "טבע וטיולים", "ערב רגוע בבית"], { nominal: true }),
      q(30, "כמה רחוק אתה מוכן לנסוע בשביל קשר?", "מרחק", ["רק קרוב אליי, באותה עיר", "עד שעה נסיעה", "לכל מקום בארץ", "גם מעבר לים"]),
    ],
  },
];

/** The v3 full game: 25 questions in 5 chapters; kept so games started on it still open correctly. */
export const V3_ROUNDS: Round[] = [
  {
    number: 1,
    title: "דייטים, זוגיות ואהבה",
    intro: "בחרו את התשובה שהכי מתארת אתכם. אין תשובות נכונות או לא נכונות. המטרה היא להכיר באמת, עוד לפני שנפגשים.",
    questions: [
      q(1, "מי לדעתך צריך לשלם בדייט הראשון?", "מי משלם בדייט הראשון", ["הגבר משלם", "האישה משלמת", "חצי־חצי", "מי שהזמין משלם", "מחליטים יחד"], { nominal: true }),
      q(2, "איזה קשר אתה מחפש כרגע?", "סוג הקשר", ["זוגיות רצינית עם כוונה לחיים משותפים", "זוגיות רצינית, אבל בלי לחץ", "קשר קליל ולא מחייב", "חברות ובילויים, ונראה לאן זה מתקדם", "עדיין לא החלטתי"], { values: [0, 1, 3, 2, 1.5], critical: true }),
      q(3, "מהי תפיסת הזוגיות שלך?", "תפיסת הזוגיות", ["זוגיות מונוגמית ובלעדית", "זוגיות פתוחה בהסכמה", "פוליאמוריה", "עדיין בוחן מה מתאים לי"], { values: [0, 2, 3, 1], critical: true }),
    ],
  },
  {
    number: 2,
    title: "עבודה, כסף ועצמאות",
    questions: [
      q(5, "באילו שעות אתה עובד בדרך כלל?", "שעות עבודה", ["בעיקר בשעות היום", "בעיקר בשעות הלילה", "במשמרות משתנות", "שעות גמישות ללא סדר יום קבוע", "אינני עובד כרגע"], { nominal: true }),
      q(6, "האם אתה עצמאי או שכיר?", "עצמאי או שכיר", ["עצמאי", "שכיר", "גם עצמאי וגם שכיר", "לא עובד כרגע"], { nominal: true }),
      q(7, "העבודה שלך בעיקר:", "סוג העבודה", ["פיזית", "מנטלית / משרדית", "משלבת עבודה פיזית ומנטלית", "לא עובד כרגע"], { nominal: true }),
      q(8, "מהי ההשכלה שלך?", "השכלה", ["השכלה תיכונית", "הכשרה מקצועית או תעודה", "תואר ראשון", "תואר שני ומעלה", "אוטודידקט – לומד בעיקר בעצמי", "אחר"], { values: [0, 1, 2, 3, 1.5, 1.5] }),
      q(9, "איך היית מתאר את סוף החודש שלך?", "מצב כלכלי", ["סוגר את החודש בנוחות, ואפילו משאיר קצת בצד", "סוגר את החודש, פחות או יותר בדיוק", "לפעמים החודש קצת ארוך מהמשכורת", DECLINE], { optional: true }),
      q(31, "האם יש לך רכב?", "רכב", YES_NO, { nominal: true }),
      q(12, "זכית ב־10 מיליון ₪ בלוטו. מה תעשה קודם?", "זכייה בלוטו", ["אקנה בית", "אשקיע את הכסף", "אעזוב את העבודה ואטייל בעולם", "אעזור למשפחה ולחברים", "אפתח עסק או אגשים חלום", "אשלב כמה מהאפשרויות"], { nominal: true }),
    ],
  },
  {
    number: 3,
    title: "ילדים ומשפחה",
    questions: [
      q(14, "האם יש לך ילדים?", "ילדים קיימים", ["אין לי ילדים", "כן, ילד אחד", "כן, שני ילדים", "כן, שלושה ילדים או יותר"]),
      q(15, "האם אתה רוצה ילדים בעתיד?", "ילדים בעתיד", ["כן, בהחלט", "אולי, תלוי בבת הזוג ובנסיבות", "לא, אינני רוצה ילדים", "כבר יש לי ילדים ואינני רוצה נוספים", "עדיין לא החלטתי"], { values: [0, 1.5, 3, 3, 1.5], critical: true }),
    ],
  },
  {
    number: 4,
    title: "אורח חיים והרגלים",
    questions: [
      q(16, "האם אתה עושה ספורט?", "ספורט", ["כמעט כל יום", "3–4 פעמים בשבוע", "פעם או פעמיים בשבוע", "לעיתים רחוקות", "בכלל לא"]),
      q(17, "עד כמה אתה מקפיד על תזונה?", "תזונה", ["מקפיד מאוד על תזונה בריאה", "משתדל לאכול בריא רוב הזמן", "אוכל מה שבא לי, עם קצת מודעות", "לא מייחס חשיבות מיוחדת לתזונה"]),
      q(18, "האם אתה מעשן?", "עישון", ["לא, מעולם לא עישנתי", "לא, הפסקתי לעשן", "כן, מדי פעם", "כן, באופן קבוע"], { values: [0, 0, 2, 3], critical: true }),
      q(19, "האם אתה שותה אלכוהול?", "אלכוהול", ["בכלל לא", "באירועים מיוחדים בלבד", "מדי פעם, בבילויים", "כמה פעמים בשבוע", "כמעט בכל יום"]),
      q(20, "האם אתה משתמש בסמים, כולל קנאביס (וויד)?", "סמים וקנאביס", YES_NO, { values: [0, 2], critical: true, optional: true }),
      q(21, "האם אתה אוהב לבשל?", "בישול", YES_NO, { nominal: true }),
      q(22, "האם יש לך תחביב קבוע?", "תחביב קבוע", YES_NO, { nominal: true }),
      q(23, "האם יש לך קעקועים?", "קעקועים", YES_NO, { nominal: true }),
    ],
  },
  {
    number: 5,
    title: "השקפות ובילויים",
    questions: [
      q(26, "איך אתה מגדיר את עצמך מבחינה דתית?", "דת ומסורת", ["חילוני", "מסורתי", "דתי", "חרדי", "אחר"], { values: [0, 1, 2, 3, 1] }),
      q(27, "מה ההשקפה הפוליטית שלך?", "פוליטיקה", ["שמאל", "מרכז", "ימין", "לא מתעניין בפוליטיקה", DECLINE], { nominal: true, optional: true }),
      q(28, "מה היחס שלך לחיות מחמד?", "חיות מחמד", ["יש לי חיית מחמד", "אין לי, אבל אוהב חיות", "מעדיף בלי חיות בבית", "אלרגי לחיות"], { values: [0, 1, 2, 3] }),
      q(29, "איך אתה הכי אוהב לבלות?", "סגנון בילוי", ["מסיבות ומועדונים", "מסעדות ובתי קפה", "טבע וטיולים", "ערב רגוע בבית"], { nominal: true }),
      q(30, "כמה רחוק אתה מוכן לנסוע בשביל קשר?", "מרחק", ["רק קרוב אליי, באותה עיר", "עד שעה נסיעה", "לכל מקום בארץ", "גם מעבר לים"]),
    ],
  },
];

/**
 * The current full game (v4): v3 without religion (26) and politics (27). Why: the owner removed sensitive topics
 * (religion, politics, health) from the game; health questions were already only in v2.
 */
export const ROUNDS: Round[] = V3_ROUNDS.map((r) =>
  r.number === 5
    ? { ...r, title: "בילויים והעדפות", questions: r.questions.filter((x) => x.id !== 26 && x.id !== 27) }
    : r,
);

/** The 38-question set; kept so games started or finished on it still open correctly. */
export const LEGACY_ROUNDS: Round[] = [
  {
    number: 1,
    title: "מה אנחנו בכלל מחפשים?",
    intro:
      "לפני שבודקים כימיה כדאי לבדוק שאתם בכלל נוסעים לאותו יעד. כי אם אחד מחפש זוגיות והשני מחפש להעביר את הזמן, אני כבר יכולה לחסוך לכם את החניה.",
    outro: "יפה. עכשיו לפחות אנחנו יודעים למה הגעתם. השאלה היא לאן אתם רוצים להגיע.",
    questions: [
      q(1, "מה אני מחפש/ת כרגע?", "סוג הקשר", ["זוגיות רצינית", "להכיר ולראות לאן זה מתפתח", "קשר לא מחייב", "עדיין לא בטוח/ה"], { values: [0, 1, 3, 1.5], critical: true }),
      q(2, "אם תהיה בינינו התאמה טובה, הייתי רוצה קשר בלעדי?", "בלעדיות", ["כן", "כנראה שכן", "מוקדם לי לדעת", "לא"], { critical: true }),
      q(3, "באיזה קצב נוח לי שקשר חדש מתקדם?", "קצב הקשר", ["לאט ובהדרגה", "בקצב טבעי בלי חוקים", "די מהר כשיש חיבור", "תלוי באדם"], { values: [0, 1, 2, 1] }),
      q(4, "כמה מקום יש לי כרגע בחיים לזוגיות?", "מקום לזוגיות", ["הרבה", "מקום סביר", "מעט", "אני עדיין לא יודע/ת"], { values: [0, 1, 2, 1] }),
      q(5, "כמה פעמים בשבוע הייתי רוצה לראות בן/בת זוג כשהקשר מתחיל להתפתח?", "תדירות מפגשים", ["פעם", "פעמיים", "3 פעמים ומעלה", "אין לי העדפה"], { values: [0, 1, 2, 1] }),
      q(6, "אם כבר בהתחלה אגלה שאנחנו רוצים דברים שונים מהקשר –", "התמודדות עם פער בציפיות", ["אעדיף לעצור", "אדבר על זה ונראה", "אתן לזה הזדמנות בכל זאת", "תלוי בפער"], { values: [0, 1, 2, 1] }),
    ],
  },
  {
    number: 2,
    title: "החיים שאנחנו רוצים",
    intro:
      "משיכה זה נחמד, אבל היא לא מספרת לי איך החיים שלכם אמורים להיראות בעוד כמה שנים. אז עכשיו מגיעות השאלות שאנשים לפעמים דוחים עד שכבר מאוחר מדי.",
    outro: "החיים שאתם רוצים כבר על השולחן. עכשיו בואו נדבר על מה שכולם מעדיפים לא לדבר עליו.",
    questions: [
      q(7, "האם אני רוצה ילדים בעתיד?", "ילדים", ["כן", "לא", "אולי", "יש לי ילדים ואיני רוצה נוספים"], { values: [0, 3, 1.5, 3], critical: true }),
      q(8, "האם נישואים הם משהו שהייתי רוצה בעתיד?", "נישואים", ["כן", "לא", "אולי", "לא חשוב לי"], { values: [0, 3, 1.5, 2], critical: true }),
      q(9, "האם הייתי רוצה בעתיד לגור עם בן/בת זוג?", "מגורים משותפים", ["כן", "לא", "אולי", "תלוי בקשר"], { values: [0, 3, 1.5, 1] }),
      q(10, "איזה אורח חיים הכי מתאים לי?", "אורח חיים", ["ביתי ושקט", "שילוב", "פעיל וחברתי", "משתנה מאוד"], { values: [0, 1, 2, 1] }),
      q(11, "עד כמה הקריירה חשובה בחיים שלי?", "קריירה", ["מרכזית מאוד", "חשובה אבל לא הכול", "פחות מרכזית", "משתנה לפי התקופה"], { values: [0, 1, 2, 1] }),
      q(12, "עד כמה חשוב לי שבן/בת הזוג יחיו בצורה דומה לי?", "דמיון באורח החיים", ["מאוד", "במידה מסוימת", "מעט", "בכלל לא"]),
    ],
  },
  {
    number: 3,
    title: "כסף ועצמאות",
    intro:
      "ועכשיו כסף. כי כולם אוהבים להגיד שכסף לא חשוב עד שמגיע החשבון. אז בואו נראה מה אתם באמת חושבים.",
    outro: "החשבון סגור. עכשיו נכנסים לאזור שבו כולם בטוחים שהם מסכימים.",
    questions: [
      q(13, "בדייט ראשון הכי טבעי בעיניי ש-", "מי משלם בדייט", ["מי שהזמין משלם", "הגבר משלם", "מתחלקים", "לא משנה לי"], { values: [1, 0, 2, 1] }),
      q(14, "בזוגיות רצינית הייתי מעדיף/ה –", "ניהול כספים", ["כספים נפרדים", "כספים משותפים", "שילוב בין השניים", "אין לי עמדה"], { values: [0, 2, 1, 1] }),
      q(15, "פער גדול בהכנסות בין בני זוג –", "פער בהכנסות", ["לא מפריע לי", "יכול להפריע", "מפריע לי מאוד", "תלוי בהתנהלות"], { values: [0, 1, 2, 1] }),
      q(16, "מה יותר קרוב אליי?", "גישה לכסף", ["לחסוך ולתכנן", "איזון בין חיסכון להנאה", "ליהנות מהכסף עכשיו", "משתנה"], { values: [0, 1, 2, 1] }),
      q(17, "חובות כספיים משמעותיים הם דבר שצריך לספר עליו –", "שקיפות כלכלית", ["מוקדם יחסית", "כשהקשר הופך רציני", "רק כשמתכננים חיים משותפים", "זה עניין פרטי"]),
      q(18, "עצמאות כלכלית של בן/בת הזוג חשובה לי –", "עצמאות כלכלית", ["מאוד", "די חשובה", "לא במיוחד", "בכלל לא"]),
    ],
  },
  {
    number: 4,
    title: "גבולות בזוגיות",
    intro:
      "פה מתחיל להיות מעניין. כי כמעט כולם רוצים נאמנות, אבל לא כולם מתכוונים לאותו הדבר כשהם אומרים נאמנות.",
    outro: "הגבולות סומנו. נשאר רק החלק האהוב עליי.",
    questions: [
      q(19, "קשר קרוב עם אקס/ית בזמן זוגיות –", "קשר עם אקסים", ["מקובל עליי", "מקובל עם גבולות", "מפריע לי", "לא מקובל עליי"], { critical: true }),
      q(20, "פלירטוט עם אדם אחר בזמן קשר –", "פלירטוט ונאמנות", ["לא מפריע", "תלוי בסיטואציה", "חציית גבול", "מבחינתי זו בגידה"], { critical: true }),
      q(21, "האם לבני זוג צריכה להיות גישה לטלפונים זה של זו?", "פרטיות בטלפון", ["כן", "רק אם רוצים", "לא", "מבחינתי פרטיות חשובה מאוד"]),
      q(22, "בזמן ריב אני מעדיף/ה –", "התנהלות בריב", ["לדבר מיד", "להירגע ואז לדבר", "לקחת מרחק משמעותי", "תלוי במצב"], { values: [0, 1, 2, 1] }),
      q(23, "כמה מרחב אישי אני צריך/ה בתוך זוגיות?", "מרחב אישי", ["מעט", "במידה בינונית", "הרבה", "משתנה"], { values: [0, 1, 2, 1] }),
      q(24, "אם משהו מפריע לי בתחילת קשר –", "תקשורת על מה שמפריע", ["אומר/ת מיד", "מחכה לזמן מתאים", "בודק/ת אם זה ממשיך", "מתקשה לדבר על דברים כאלה"]),
    ],
  },
  {
    number: 5,
    title: "הדיל-ברייקרים",
    intro:
      "הגענו לחלק שאני הכי אוהבת. הדברים שאנשים אומרים עליהם 'קטן עליי' עד שהם מגלים שממש לא קטן עליהם. אז בלי להיות מנומסים.",
    questions: [
      q(25, "עישון אצל בן/בת זוג –", "עישון", ["בסדר מבחינתי", "מעדיף/ה שלא", "מפריע לי מאוד", "דיל-ברייקר"], { critical: true }),
      q(26, "שתייה מרובה של אלכוהול –", "אלכוהול", ["לא מפריעה", "תלוי בתדירות", "מפריעה לי", "דיל-ברייקר"], { critical: true }),
      q(27, "מרחק גיאוגרפי משמעותי –", "מרחק גיאוגרפי", ["לא מפריע", "אפשר להתמודד", "יהיה קשה", "דיל-ברייקר"], { critical: true }),
      q(28, "פער גדול באורח החיים –", "פער באורח החיים", ["יכול לעבוד", "תלוי בפער", "בעייתי מבחינתי", "דיל-ברייקר"], { critical: true }),
      q(29, "אם אגלה עכשיו פער גדול בנושא שחשוב לי –", "פער בנושא חשוב", ["עדיין ארצה להיפגש", "ארצה לדבר לפני", "אחשוב על זה", "כנראה שלא אפגש"], { critical: true }),
      q(30, "ועכשיו, אחרי השאלות האלה – האם אני רוצה להיפגש?", "האם רוצים להיפגש", ["כן", "כן, אבל יש משהו שאני רוצה לברר קודם", "עדיין לא בטוח/ה", "לא"], { critical: true }),
    ],
  },
  {
    number: 6,
    title: "השאלות שלא תמיד שואלים לפני הדייט",
    intro:
      "רגע לפני שאני חושפת הכול, עוד כמה שאלות שאנשים בדרך כלל שומרים לדייט השלישי. או לריב הראשון. אין פה תשובות נכונות, רק תשובות כנות.",
    questions: [
      q(31, "עד כמה חשוב לך שהאדם שתצא/י איתו יחזיק בהשקפה פוליטית דומה לשלך?", "השקפה פוליטית", ["קריטי", "חשוב, אבל אפשר לחיות עם פערים", "לא ממש חשוב", "בכלל לא משנה"], { critical: true }),
      q(32, "איזה מקום היית רוצה שלדת או למסורת יהיה במערכת היחסים שלך?", "דת ומסורת", ["מקום מרכזי מאוד", "חשוב לי לשמור על מסורת מסוימת", "מעט מאוד", "בכלל לא"], { critical: true }),
      q(33, "מה דעתך על הימורים במסגרת זוגיות?", "הימורים", ["מבחינתי זה קו אדום", "מקובל רק לעיתים רחוקות ובסכומים קטנים", "אין לי בעיה כל עוד יש גבולות ברורים", "לא מפריע לי"], { critical: true }),
      q(34, "עד כמה התאמה מינית חשובה לך במערכת יחסים?", "התאמה מינית", ["קריטית", "חשובה מאוד", "חשובה אבל לא מרכזית", "משנית"], { critical: true }),
      q(35, "עד כמה חשוב לך שהאדם שתצא/י איתו ישמור על אורח חיים פעיל או יעשה ספורט?", "אורח חיים פעיל", ["חשוב מאוד", "רצוי אבל לא חובה", "לא ממש משנה לי", "בכלל לא חשוב"]),
      q(36, "כשמשהו מפריע לך במערכת יחסים, מה בדרך כלל מתאים לך יותר?", "כשמשהו מפריע", ["לדבר על זה מיד", "לקחת קצת זמן ואז לדבר", "לחכות שהצד השני יפתח את הנושא", "להימנע מעימות ככל האפשר"]),
      q(37, "כשיש מחלוקת משמעותית בזוגיות, איך היית רוצה לפתור אותה?", "פתרון מחלוקות", ["לדבר עד שמגיעים לפתרון", "לקחת הפסקה ולחזור לשיחה רגועים יותר", "שכל צד יתפשר קצת", "לקבל את העובדה שלא חייבים להסכים על הכול"], { nominal: true }),
      q(38, "מה מבחינתך הגבול שאסור לחצות בזמן ריב?", "הגבול בזמן ריב", ["צעקות", "קללות או השפלות", "התעלמות ממושכת", "לערב אנשים אחרים"], { nominal: true }),
    ],
  },
];

export type QuestionSet = {
  id: "v4" | "v3" | "v2" | "legacy" | "trial4" | "trial" | "trial-old";
  unit: string;
  rounds: Round[];
  questions: Question[];
  total: number;
  /** The free first stage: only the first FREE_COUNT questions. */
  trial?: boolean;
};

const makeSet = (id: QuestionSet["id"], unit: string, rounds: Round[]): QuestionSet => {
  const questions = rounds.flatMap((r) => r.questions);
  return { id, unit, rounds, questions, total: questions.length };
};

export const CURRENT_SET = makeSet("v4", "פרק", ROUNDS);
export const V3_SET = makeSet("v3", "פרק", V3_ROUNDS);
export const V2_SET = makeSet("v2", "פרק", V2_ROUNDS);
export const LEGACY_SET = makeSet("legacy", "סבב", LEGACY_ROUNDS);

/** The first free stage (placeholder questions); kept so free games already played on it still open. */
const OLD_FREE_ROUNDS: Round[] = [
  {
    number: 1,
    title: "היכרות ראשונה",
    intro: "חמש שאלות קלילות כדי להתחיל. בחרו את התשובה שהכי מתארת אתכם.",
    questions: [
      q(101, "מה הבילוי המושלם שלך בערב חופשי?", "ערב חופשי", ["ערב בבית עם סדרה", "מסעדה טובה", "יציאה עם חברים", "טיול בטבע", "הופעה או מסיבה"], { nominal: true }),
      q(102, "אתה יותר טיפוס של בוקר או של לילה?", "בוקר או לילה", ["טיפוס של בוקר", "טיפוס של לילה", "תלוי ביום"], { nominal: true }),
      q(103, "איך נראית החופשה החלומית שלך?", "חופשה חלומית", ["חוף ים ושמש", "עיר גדולה בחו״ל", "טבע והרים", "בבית, בלי לזוז"], { nominal: true }),
      q(104, "כמה חשוב לך הומור אצל בן או בת הזוג?", "הומור", ["מאוד חשוב", "חשוב", "פחות חשוב"]),
      q(105, "כלבים או חתולים?", "חיות מחמד", ["כלבים", "חתולים", "גם וגם", "בלי חיות"], { nominal: true }),
    ],
  },
];

/** The v3 free stage (included religion); kept so free games already played on it still open. */
const V3_TRIAL_IDS = [2, 3, 15, 26, 18];
const V3_FREE_ROUNDS: Round[] = [
  {
    number: 1,
    title: "חמש שאלות ראשונות",
    intro: "חמש שאלות על מה שהכי משנה: סוג הקשר, בלעדיות, ילדים, דת ועישון. בחרו את התשובה שהכי מתארת אתכם.",
    questions: V3_TRIAL_IDS.map((id) => V3_ROUNDS.flatMap((r) => r.questions).find((x) => x.id === id)!),
  },
];

/** The free stage now: five questions that matter most, taken from the full game, without religion or politics. */
const TRIAL_IDS = [2, 3, 15, 18, 30];
const FREE_ROUNDS: Round[] = [
  {
    number: 1,
    title: "חמש שאלות ראשונות",
    intro: "חמש שאלות על מה שהכי משנה: סוג הקשר, בלעדיות, ילדים, עישון ומרחק. בחרו את התשובה שהכי מתארת אתכם.",
    questions: TRIAL_IDS.map((id) => ROUNDS.flatMap((r) => r.questions).find((x) => x.id === id)!),
  },
];

export const FREE_COUNT = FREE_ROUNDS.flatMap((r) => r.questions).length;
export const TRIAL_SET: QuestionSet = { ...makeSet("trial4", "פרק", FREE_ROUNDS), trial: true };
export const V3_TRIAL_SET: QuestionSet = { ...makeSet("trial", "פרק", V3_FREE_ROUNDS), trial: true };
export const OLD_TRIAL_SET: QuestionSet = { ...makeSet("trial-old", "פרק", OLD_FREE_ROUNDS), trial: true };
export const getSet = (id: QuestionSet["id"]) =>
  id === "legacy" ? LEGACY_SET : id === "v2" ? V2_SET : id === "v3" ? V3_SET
  : id === "trial4" ? TRIAL_SET : id === "trial" ? V3_TRIAL_SET : id === "trial-old" ? OLD_TRIAL_SET : CURRENT_SET;

export const QUESTIONS: Question[] = CURRENT_SET.questions;
export const TOTAL = QUESTIONS.length;

export type Bucket = "common" | "talk" | "skip";

export type Comparison = {
  question: Question;
  a: Answer;
  b: Answer;
  bucket: Bucket;
};

/** False when the answer was skipped, hidden or "prefer not to answer": it is then left out of the match. */
export function isUsable(question: Question, x: Answer | null | undefined): x is Answer {
  if (x == null) return false;
  if (Array.isArray(x)) return x.length > 0;
  return x >= 0 && question.options[x] !== DECLINE;
}

export function answerText(question: Question, x: Answer | null | undefined): string {
  if (x == null || x === SKIPPED) return "דילג/ה על השאלה";
  if (x === NOT_SHARED) return "בחר/ה לא לשתף";
  if (Array.isArray(x)) return x.map((i) => question.options[i]).join(", ");
  return question.options[x] ?? "";
}

export function classify(question: Question, a: Answer, b: Answer): Bucket {
  if (Array.isArray(a) || Array.isArray(b)) {
    const sa = [...(Array.isArray(a) ? a : [a])].sort().join();
    const sb = [...(Array.isArray(b) ? b : [b])].sort().join();
    return sa === sb ? "common" : "talk";
  }
  if (question.nominal) return a === b ? "common" : question.critical ? "skip" : "talk";
  const v = question.values ?? question.options.map((_, i) => i);
  const d = Math.abs((v[a] ?? a) - (v[b] ?? b));
  // Deal-breaker answer by one side while the other doesn't share it
  const dealIdx = question.options.indexOf("דיל-ברייקר");
  if (dealIdx >= 0 && a !== b && (a === dealIdx || b === dealIdx)) return "skip";
  if (question.id === 30 && a !== b && (a === 3 || b === 3)) return "skip";
  if (d === 0) return "common";
  if (d <= 1) return "talk";
  if (d <= 1.5) return question.critical ? "skip" : "talk";
  return question.critical ? "skip" : "talk";
}

/** Health/emotional questions and skipped answers never count toward the match. */
export function compare(a: Answer[], b: Answer[], set: QuestionSet = CURRENT_SET): Comparison[] {
  // Games started before a round was added only compare questions both players answered.
  return set.questions.flatMap((question, i) =>
    question.private || !isUsable(question, a[i]) || !isUsable(question, b[i])
      ? []
      : [{ question, a: a[i]!, b: b[i]!, bucket: classify(question, a[i]!, b[i]!) }],
  );
}

/** Per-round tally of the 38-question set: similar answers vs significant gaps (no answer is "right"). */
export function roundSummary(items: Comparison[], roundNumber: number) {
  const round = LEGACY_ROUNDS.find((r) => r.number === roundNumber)!;
  const list = items.filter((x) => round.questions.includes(x.question));
  const isGap = (x: Comparison) => {
    if (x.bucket === "skip") return true;
    if (x.question.nominal) return false;
    const v = x.question.values ?? x.question.options.map((_, i) => i);
    return Math.abs(v[x.a as number]! - v[x.b as number]!) >= 2;
  };
  const similar = list.filter((x) => x.bucket === "common").length;
  const gaps = list.filter(isGap).length;
  return { total: list.length, similar, gaps, close: list.length - similar - gaps };
}

export type Ending = "both" | "clarify" | "no";

export function ending(a30: number, b30: number): Ending {
  if (a30 === 3 || b30 === 3) return "no";
  if (a30 === 0 && b30 === 0) return "both";
  return "clarify";
}

/** Checks one player's submission against a question set. */
export function validAnswers(set: QuestionSet, answers: unknown[]): answers is Answer[] {
  const legacyOk = set.id === "legacy" && (answers.length === 30 || answers.length === 38);
  if (answers.length !== set.total && !legacyOk) return false;
  return answers.every((x, i) => {
    const qn = set.questions[i]!;
    const ok = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < qn.options.length;
    if (Array.isArray(x)) return !!qn.multi && x.length > 0 && x.every(ok) && new Set(x).size === x.length;
    return ok(x) || (!!qn.optional && x === SKIPPED);
  });
}

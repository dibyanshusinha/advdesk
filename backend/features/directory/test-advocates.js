/**
 * 200 made-up advocates, so that there is something to test. They are marked verified
 * without a check, so they belong only on your computer or on a hosted test site, which
 * says on every page that they are made up.
 */
import {
  PRACTICES,
  enrolmentKey,
  needsReview,
  profileSchema,
} from "./profile.js";
import { hashPassword, passwordMatches } from "./sign-in.js";

/** Only for the local database: anyone can read it here. */
export const TEST_PASSWORD = "test-advocate";
const DAY = 86_400_000;
const NOTE = "Made-up advocate for testing";
/** example.com is reserved for examples, so these addresses can belong to nobody. */
export const emailOf = (number) =>
  `test.advocate${String(number).padStart(3, "0")}@example.com`;
const TEST_EMAILS = "test.advocate___@example.com";

const FIRST =
  "Aarti Abhay Alok Anjali Arvind Bharti Chandan Deepa Dilip Farah Gaurav Geeta Harish Imran Ishita Jaspreet Kavita Kunal Lalita Mahesh Meera Mohan Nandini Naveen Neha Pankaj Pooja Prakash Rakesh Rekha Ritu Sanjay Shabnam Shalini Sunil Swati Tarun Usha Vikram Zoya".split(
    " ",
  );
const LAST =
  "Ansari Banerjee Bhagat Das Fernandes Ghosh Iyer Jha Kaur Khan Kumar Mahto Mehta Menon Mishra Munda Nair Oraon Patel Prasad Rao Reddy Sahu Sharma Singh Sinha Tirkey Verma Yadav".split(
    " ",
  );
// Most are around Ranchi, where a long list is worth testing. [city, council, how many]
const CITIES = [
  ["Ranchi, Jharkhand", "Jharkhand", 55],
  ["Jamshedpur, Jharkhand", "Jharkhand", 15],
  ["Dhanbad, Jharkhand", "Jharkhand", 12],
  ["Bokaro, Jharkhand", "Jharkhand", 8],
  ["Hazaribagh, Jharkhand", "Jharkhand", 5],
  ["Khunti, Jharkhand", "Jharkhand", 5],
  ["Patna, Bihar", "Bihar", 5],
  ["Kolkata, West Bengal", "West Bengal", 5],
  ["Delhi, Delhi", "Delhi", 5],
  ["Mumbai, Maharashtra", "Maharashtra and Goa", 5],
  ["Pune, Maharashtra", "Maharashtra and Goa", 5],
  ["Bengaluru, Karnataka", "Karnataka", 5],
  ["Chennai, Tamil Nadu", "Tamil Nadu and Puducherry", 5],
  ["Hyderabad, Telangana", "Telangana", 5],
  ["Ahmedabad, Gujarat", "Gujarat", 5],
  ["Jaipur, Rajasthan", "Rajasthan", 5],
  ["Lucknow, Uttar Pradesh", "Uttar Pradesh", 5],
  ["Bhopal, Madhya Pradesh", "Madhya Pradesh", 5],
  ["Raipur, Chhattisgarh", "Chhattisgarh", 5],
  ["Bhubaneswar, Odisha", "Odisha", 5],
  [
    "Guwahati, Assam",
    "Assam, Nagaland, Mizoram, Arunachal Pradesh and Sikkim",
    5,
  ],
  ["Kochi, Kerala", "Kerala", 5],
  ["Chandigarh, Chandigarh", "Punjab and Haryana", 5],
  ["Dehradun, Uttarakhand", "Uttarakhand", 5],
  ["Visakhapatnam, Andhra Pradesh", "Andhra Pradesh", 5],
  ["Shimla, Himachal Pradesh", "Himachal Pradesh", 5],
];

/** The same 200 every time, as { email, profile, status, takingCases, boosted }. */
export function testAdvocates(now = Date.now()) {
  const thisYear = new Date(now).getUTCFullYear();
  const advocates = [];
  for (const [city, council, count] of CITIES) {
    const town = city.split(",")[0];
    let next = 0;
    for (let i = 0; i < count; i++) {
      const number = advocates.length + 1;
      // Going round the list gives every city every kind of case.
      const practices = Array.from(
        { length: count > 5 ? 1 + (i % 4) : 3 },
        () => PRACTICES[next++ % PRACTICES.length],
      );
      // Criminal defence near Ranchi fills more than one page.
      if (count > 50 && i % 2 && !practices.includes(PRACTICES[0]))
        practices[0] = PRACTICES[0];
      const year = thisYear - 1 - ((number * 7) % 34);
      const day = String(1 + (number % 28)).padStart(2, "0");
      // Ranchi also has some of every other state.
      const [status, takingCases] =
        count <= 50 || i % 4
          ? ["verified", true]
          : i < 40
            ? ["pending", true]
            : i < 48
              ? ["returned", true]
              : ["verified", false];
      advocates.push({
        email: emailOf(number),
        status,
        takingCases,
        boosted: status === "verified" && takingCases && number % 37 === 0,
        profile: {
          name: `${FIRST[(number * 11) % FIRST.length]} ${LAST[(number * 5) % LAST.length]}`,
          // Nobody can have this number.
          phone: `+91 00000 00${String(number).padStart(3, "0")}`,
          email: emailOf(number),
          address: `Test chamber ${number}, Civil Court, ${town}`,
          enrolmentNumber: `TEST/${String(number).padStart(4, "0")}/${year}`,
          enrolmentDate: `${year}-0${1 + (number % 9)}-${day}`,
          council,
          barAssociation: `${town} Test Bar Association`,
          qualifications: ["BA, LLB", "LLB", "BBA, LLB", "BCom, LLB, LLM"][
            number % 4
          ],
          practices,
          cities: [city],
        },
      });
    }
  }
  return advocates;
}

export async function countTestAdvocates(database) {
  const found = await database.query(
    "SELECT id FROM accounts WHERE email LIKE $1",
    [TEST_EMAILS],
  );
  return found.length;
}

/** Give those already there a new shared password, unless they have it. */
export async function setTestPassword(database, password) {
  const [first] = await database.query(
    "SELECT password_hash FROM accounts WHERE email = $1 AND role = 'advocate'",
    [emailOf(1)],
  );
  if (first && (await passwordMatches(password, first.password_hash))) return;
  await database.query(
    "DELETE FROM sessions USING accounts WHERE account_id = accounts.id AND email LIKE $1",
    [TEST_EMAILS],
  );
  await database.query(
    "UPDATE accounts SET password_hash = $1 WHERE email LIKE $2",
    [await hashPassword(password), TEST_EMAILS],
  );
}

export async function removeTestAdvocates(database) {
  const removed = await database.query(
    "DELETE FROM accounts WHERE email LIKE $1 RETURNING id",
    [TEST_EMAILS],
  );
  return removed.length;
}

/** Add them through the same steps as real ones. Returns how many. */
export async function addTestAdvocates(
  database,
  store,
  { now = Date.now(), password = TEST_PASSWORD } = {},
) {
  await removeTestAdvocates(database);
  const passwordHash = await hashPassword(password);
  const advocates = testAdvocates(now);
  for (const { email, profile, status, takingCases, boosted } of advocates) {
    const data = profileSchema.parse(profile);
    const id = await store.createAccount({
      email,
      role: "advocate",
      passwordHash,
      now,
    });
    const key = enrolmentKey(data);
    await store.saveProfile(id, { data, enrolmentKey: key, needsReview, now });
    if (!takingCases) await store.setTakingCases(id, false);
    if (status !== "pending")
      await store.review(id, {
        decision: status === "verified" ? "verify" : "return",
        version: 1,
        note: NOTE,
        now,
      });
    if (boosted)
      await store.boost(id, { until: now + 30 * DAY, note: NOTE, now });
  }
  return advocates.length;
}

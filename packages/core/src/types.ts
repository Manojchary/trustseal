import { keccak256, stringToBytes, type Hex } from "viem";

export type ClaimDef = { key: string; label: string; kind: "text" | "number" | "date"; required: boolean; example: string };
export type CredentialType = {
  name: string;
  title: string;
  vct: string;
  schemaId: Hex;
  achievementLabel: string;
  fieldLabel: string;
  claims: ClaimDef[];
};

const TYPE_BASE = "https://trustseal.app/types";
export const schemaIdOf = (vct: string): Hex => keccak256(stringToBytes(vct));

const define = (name: string, title: string, achievementLabel: string, fieldLabel: string, claims: ClaimDef[]): CredentialType => {
  const vct = `${TYPE_BASE}/${name}/v1`;
  return { name, title, vct, schemaId: schemaIdOf(vct), achievementLabel, fieldLabel, claims };
};
const c = (key: string, label: string, kind: ClaimDef["kind"], required: boolean, example: string): ClaimDef => ({ key, label, kind, required, example });
const name = c("name", "Full name", "text", true, "Sneha Reddy");

/** Claim names follow W3C VC 2.0 / Open Badges 3.0 vocabulary where one exists. */
export const CREDENTIAL_TYPES: CredentialType[] = [
  define("DegreeCredential", "Degree", "Degree", "Field of study", [
    name,
    c("dateOfBirth", "Date of birth", "date", false, "2005-03-14"),
    c("enrollmentNumber", "Enrolment number", "text", true, "EIT22CS041"),
    c("cgpa", "CGPA", "number", false, "8.7"),
    c("graduationYear", "Graduation year", "number", true, "2026"),
    c("awardedOn", "Awarded on", "date", false, "2026-06-20"),
  ]),
  define("CertificationCredential", "Certification", "Certification", "Skill area", [
    name,
    c("certificateNumber", "Certificate number", "text", true, "SF-2026-0117"),
    c("score", "Score", "number", false, "91"),
    c("awardedOn", "Awarded on", "date", true, "2026-11-02"),
  ]),
  define("InternshipCredential", "Internship", "Role", "Team", [
    name,
    c("startDate", "Start date", "date", true, "2026-05-01"),
    c("endDate", "End date", "date", true, "2026-07-31"),
    c("performance", "Performance", "text", false, "Exceeds expectations"),
  ]),
  define("HackathonAwardCredential", "Hackathon award", "Award", "Event", [
    name,
    c("teamName", "Team name", "text", true, "Merkle Minds"),
    c("position", "Position", "text", true, "Winner"),
    c("awardedOn", "Awarded on", "date", true, "2026-12-12"),
  ]),
];
export const typeByVct = (vct: string) => CREDENTIAL_TYPES.find((t) => t.vct === vct);
export const typeByName = (n: string) => CREDENTIAL_TYPES.find((t) => t.name === n);

/** Returns an error message, or null when the value fits the claim definition. */
export function claimError(def: ClaimDef, value: unknown): string | null {
  const v = value == null ? "" : String(value).trim();
  if (!v) return def.required ? `${def.label} is required` : null;
  if (v.length > 200) return `${def.label} is too long`;
  if (def.kind === "number" && !/^-?\d+(\.\d+)?$/.test(v)) return `${def.label} must be a number`;
  if (def.kind === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))))
    return `${def.label} must be a date (YYYY-MM-DD)`;
  return null;
}

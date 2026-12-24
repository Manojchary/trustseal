/** Demo people. `key` is an index into Anvil's public test accounts. All names are fictional. */
export type Persona = { id: string; name: string; role: string; email: string; home: string; key?: number };
export const PERSONAS: Persona[] = [
  { id: "council1", name: "Regulator (demo)", role: "Council seat 1", email: "regulator@council.example", home: "/council", key: 1 },
  { id: "council2", name: "Industry Body (demo)", role: "Council seat 2", email: "industry@council.example", home: "/council", key: 2 },
  { id: "council3", name: "Academic Consortium (demo)", role: "Council seat 3", email: "academic@council.example", home: "/council", key: 3 },
  { id: "eit", name: "Dr. Kavitha Rao", role: "Example Institute of Technology", email: "kavitha@eit.example", home: "/issuer", key: 4 },
  { id: "skillforge", name: "Arjun Mehta", role: "Skillforge Academy", email: "arjun@skillforge.example", home: "/issuer", key: 5 },
  { id: "gou", name: "Global Open University", role: "Applicant (not authorized)", email: "admissions@globalopen.example", home: "/issuer", key: 6 },
  { id: "sneha", name: "Sneha Reddy", role: "Student", email: "sneha@student.example", home: "/wallet" },
  { id: "acme", name: "Priya, Acme HR", role: "Employer", email: "priya@acme.example", home: "/verifier" },
];

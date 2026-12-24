# References

Accessed 19 Dec 2026. Labels `[S#]` are used throughout the docs.

## Standards

| ID | Source | Used for |
|---|---|---|
| S1 | W3C, "The Verifiable Credentials 2.0 family of specifications is now a W3C Recommendation" (May 2025). https://www.w3.org/news/2025/the-verifiable-credentials-2-0-family-of-specifications-is-now-a-w3c-recommendation | VCDM 2.0, Data Integrity, EdDSA/ECDSA cryptosuites are Recommendations |
| S2 | W3C, Bitstring Status List v1.0, Recommendation 15 May 2025. https://www.w3.org/TR/vc-status-list/ | Herd-privacy status lists; 16 KB / 131,072-entry minimum |
| S3 | W3C, Data Integrity BBS Cryptosuites v1.0, Candidate Recommendation Draft, 2 Sep 2026. https://www.w3.org/TR/2026/CRD-vc-di-bbs-20260902/ | BBS is still CR, not a Recommendation |
| S4 | IETF RFC 9901, Selective Disclosure for JSON Web Tokens (SD-JWT), Nov 2025. https://www.rfc-editor.org/rfc/rfc9901 | Salted-hash selective disclosure; Key Binding JWT |
| S5 | OpenID Foundation, OpenID for Verifiable Credential Issuance 1.0 (Final, Sep 2025). https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0.html ; DCP WG status slides (OID4VP 1.0 Final 9 Jul 2025): https://openid.net/wg/digital-credentials-protocols/ | Issuance/presentation protocols for the roadmap |
| S6 | 1EdTech, Open Badges Specification v3.0. https://www.imsglobal.org/spec/ob/v3p0 | Achievement vocabulary aligned to VCDM 2.0 |
| S22 | OpenWallet Foundation, sd-jwt-js. https://github.com/openwallet-foundation/sd-jwt-js | TypeScript SD-JWT library (RFC 9901); SD-JWT VC still a draft (draft-15 per package README) |
| S23 | Digital Bazaar, `@digitalbazaar/vc` README. https://github.com/digitalbazaar/vc | `ecdsa-sd-2023` and `bbs-2023` JS support for the roadmap |

## India: ecosystem, regulation, fraud evidence

| ID | Source | Used for |
|---|---|---|
| S7 | NAD (DigiLocker) FAQ and About. https://nad.digilocker.gov.in/faq ; https://nad.digilocker.gov.in/about | Consent-based verification by Verifying Partners |
| S8 | PIB, National Academic Depository factsheet, 7 Jul 2026. https://pib.gov.in/FactsheetDetails.aspx?Id=150733 | NAD workflow, fraud risk of paper documents |
| S9 | PIB, "DPDP Rules, 2025 Notified", 17 Nov 2025. https://pib.gov.in/PressReleasePage.aspx?PRID=2190655 ; AZB & Partners via Mondaq on phased rollout to May 2027 | Data protection obligations |
| S16 | PIB, National Blockchain Framework backgrounder, 24 Oct 2025. https://pib.gov.in/PressReleasePage.aspx?PRID=2182023 | Vishvasya permissioned stack; certificate use cases |
| S17 | Arab Times / Careers360 on Kerala racket, 10 Dec 2025. https://www.arabtimesonline.com/news/massive-india-wide-fake-degree-scam-cracked-over-100000-certificates-seized | ~100,000 fake certificates, ~22 universities |
| S18 | Careers360 (PTI), Delhi Govindpuri racket, 10 Apr 2026. https://news.careers360.com/delhi-fake-degree-racket-busted-seven-arrested-govindpuri-forged-certificates-seized-police-investigation | Back-dated degrees for sale |
| S19 | Careers360 (PTI), Kanpur racket, 19 May 2026. https://news.careers360.com/kanpur-police-bust-fake-degree-racket-spanning-states-forged-phd-llb-bpharma-certificates-seized | Multi-state forged marksheets |
| S20 | AuthBridge Workforce Fraud Files H1 FY26 via Asianet Newsable, Feb 2026. https://newsable.asianetnews.com/business/hiring-fraud-persists-whitecollar-gig-worker-discrepancies-rise-articleshow-qaygl0a | 4.49% education-check discrepancy |
| S21 | Careers360, UGC fake universities list 2026 (32 institutions). https://news.careers360.com/ugc-lists-32-fake-universities-operation-in-india-asks-students-parents-check-before-admission-delhi-up-andhra-karnataka-kerala-sc ; official list: https://www.ugc.gov.in/universitydetails/Fakeuniversity | Malicious-issuer threat is real |
| S24 | EY India, "The First Firewall" press release, 29 May 2025. https://ey.com/en_in/newsroom/2025/05/employment-fraud-on-the-rise-ey-study-calls-for-tech-enabled-vigilance-in-hiring-amidst-rising-risks-across-sectors | Employment fraud trend |
| S25 | APAAR portal. https://apaar.education.gov.in/ | One Nation One Student ID, DigiLocker linkage |
| S26 | Careers360, "Academic Bank of Credits: 1,800 institutions on board, only 30% able to upload data". https://news.careers360.com/academic-bank-credits-abc-apaar-id-login-digilocker-1800-institutions-30-percent-upload-aadhaar-problems-ncrf-education-ministry/amp | Adoption gaps (report date not confirmed; treat as directional) |

## Competitors and comparable systems

| ID | Source | Used for |
|---|---|---|
| S10 | EBSI Trusted Issuers Registry API. https://hub.ebsi.eu/apis/pilot/trusted-issuers-registry ; Issuer trust model: https://hub.ebsi.eu/vc-framework/trust-model/onboard | Closest prior art for an on-chain issuer registry |
| S11 | Ethereum Attestation Service contracts. https://github.com/ethereum-attestation-service/eas-contracts | Alternative registry substrate |
| S12 | Dock Labs, "What is Dock Labs" (Truvera). https://www.dock.io/post/what-is-dock-labs | Competitor positioning |
| S13 | Affinidi Elements Services. https://www.affinidi.com/elements-services | Competitor positioning |
| S14 | MIT Solve, Blockcerts. https://solve.mit.edu/solutions/5745 ; arXiv 1910.04622 security analysis | Prior art: hash anchoring since 2016 |
| S15 | Privado ID (formerly Polygon ID) GitHub org. https://github.com/0xPolygonId | ZK credential prior art |
| S27 | TruScholar blog (Indian verification vendor). https://www.truscholar.io/blog/how-to-know-if-employer-requested-certificate-verification | Local competitor |
| S28 | Alchemy, Polygon Amoy testnet overview (15 Dec 2026). https://www.alchemy.com/overviews/polygon-amoy-testnet | Chain ID 80002, test POL |
| S29 | Coinbase Verifications (EAS on Base; EAS as OP Stack predeploy). https://www.github.com/coinbase/verifications | EAS predeploy on OP Stack chains |
| S30 | Govt. of NCT of Delhi IT Dept., Annexure-I "Phased Implementation under Rule 1(2) of the DPDP Rules, 2025". https://it.delhi.gov.in/sites/default/files/IT/generic_multiple_files/annexure-i.pdf | Consent Manager phase from 14 Nov 2026 (secondary summary) |
| S31 | Snyk Advisor, `@digitalbazaar/bbs-2023-cryptosuite`. https://snyk.io/advisor/npm-package/@digitalbazaar/bbs-2023-cryptosuite | Adoption signal (~260 weekly downloads at snapshot) |

## Items we could **not** verify (treat as assumptions)

- Current standards status of the IETF *Token Status List* draft (used by SD-JWT VC for revocation).
- Whether Safe{Wallet} multisig is deployed on Polygon Amoy at build time.
- Exact cryptosuite list inside the W3C ECDSA Cryptosuites Recommendation (we believe `ecdsa-sd-2023` is included).
- Whether DigiLocker offers partner APIs to a hackathon project.

// A deliberately limited reference registry. Exact hostname boundaries are required.
// Partner domains are not exhaustive; a mismatch is a prompt to verify, not proof of fraud.
export const brands = [
  { name: "Amazon", aliases: ["amazon"], domains: ["amazon.in", "amazon.com"] },
  {
    name: "Google",
    aliases: ["google", "gmail"],
    domains: ["google.com", "google.co.in"],
  },
  {
    name: "Microsoft",
    aliases: ["microsoft", "outlook"],
    domains: ["microsoft.com", "live.com", "office.com", "outlook.com"],
  },
  {
    name: "Apple",
    aliases: ["apple", "icloud"],
    domains: ["apple.com", "icloud.com"],
  },
  { name: "PayPal", aliases: ["paypal"], domains: ["paypal.com"] },
  { name: "Netflix", aliases: ["netflix"], domains: ["netflix.com"] },
  { name: "Flipkart", aliases: ["flipkart"], domains: ["flipkart.com"] },
  { name: "WhatsApp", aliases: ["whatsapp"], domains: ["whatsapp.com"] },
  { name: "Instagram", aliases: ["instagram"], domains: ["instagram.com"] },
  { name: "LinkedIn", aliases: ["linkedin"], domains: ["linkedin.com"] },
  { name: "GitHub", aliases: ["github"], domains: ["github.com"] },
  {
    name: "SBI",
    aliases: ["sbi", "state bank of india"],
    domains: ["sbi.co.in", "onlinesbi.sbi", "sbi.bank.in"],
  },
  {
    name: "ICICI",
    aliases: ["icici"],
    domains: ["icicibank.com", "icici.bank.in"],
  },
  {
    name: "HDFC",
    aliases: ["hdfc"],
    domains: ["hdfcbank.com", "hdfc.bank.in"],
  },
];
export const examples = [
  {
    title: "Account impersonation",
    channel: "SMS",
    text: "Amazon: Your account will be suspended immediately. Verify your password at https://amazon-security.example/login",
  },
  {
    title: "OTP request",
    channel: "WhatsApp",
    text: "SBI support: Send your OTP and PIN immediately to prevent your account from being blocked.",
  },
  {
    title: "Matching domain",
    channel: "Email",
    text: "GitHub: View your repositories at https://github.com/dashboard. No action is required.",
  },
  {
    title: "Prize and payment",
    channel: "SMS",
    text: "You won a lottery! Pay a processing fee today to claim your prize at https://prize-claim.example",
  },
  {
    title: "Hidden destination",
    channel: "Email",
    text: "Microsoft: Sign in to update your account at https://microsoft.com@account-review.example/login",
  },
  {
    title: "Safety advice",
    channel: "Other",
    text: "Never share your OTP, PIN or password with anyone. Open your banking app directly.",
  },
];
export const lessons = [
  {
    id: "domain",
    title: "Read a URL from the right place",
    tag: "LINK LITERACY",
    body: "A brand name anywhere in a link is not proof of ownership. In amazon.in.example.com, the domain belongs under example.com. In amazon.in@evil.example, the destination is evil.example. AsliX parses the actual hostname before comparing it.",
    question: "Where does https://google.com@review.example go?",
    answers: ["google.com", "review.example", "Both domains"],
    correct: 1,
  },
  {
    id: "otp",
    title: "An OTP is a key, not an identity check",
    tag: "ACCOUNT SAFETY",
    body: "An unexpected request to send a password, OTP or PIN is a reason to pause. Verify through an independently opened official app or a known contact. Do not rely on a phone number supplied by the suspicious message.",
    question:
      "An unsolicited support message asks you to send an OTP. What next?",
    answers: [
      "Send it quickly",
      "Verify independently without sharing it",
      "Ask the sender if they are genuine",
    ],
    correct: 1,
  },
  {
    id: "https",
    title: "The padlock has a limited job",
    tag: "COMMON MYTHS",
    body: "HTTPS encrypts the connection to a website. It does not establish that the site belongs to the brand it claims or that the contents are trustworthy. A phishing site can also use HTTPS.",
    question: "What does HTTPS establish?",
    answers: [
      "The company is genuine",
      "The website cannot be malicious",
      "The connection is encrypted",
    ],
    correct: 2,
  },
  {
    id: "pressure",
    title: "Urgency can bypass your judgement",
    tag: "SOCIAL ENGINEERING",
    body: "Suspension warnings, countdowns and rewards can pressure you into acting before checking. Legitimate messages can also be urgent, so interpret the signal alongside the sender, destination and action.",
    question: "Does urgency alone prove a scam?",
    answers: [
      "Yes",
      "No, it is one signal to investigate",
      "Only if it is in capital letters",
    ],
    correct: 1,
  },
];

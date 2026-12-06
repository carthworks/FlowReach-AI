import { FunnelDefinitionSchema, type FunnelDefinition } from "../types";
import { leadReplyDefaultConfig, leadReplyTemplate } from "./lead-reply";

export interface TemplatePack {
  key: string;
  name: string;
  industry: string;
  tagline: string;
  description: string;
  defaultConfig: Record<string, string>;
  definition: FunnelDefinition;
}

const clinicAppointmentTemplate: FunnelDefinition = FunnelDefinitionSchema.parse({
  key: "clinic-appointment",
  name: "Clinic Appointment Booking",
  start: "welcome",
  handoverStep: "handover",
  steps: {
    welcome: {
      kind: "ask",
      text:
        "Hello {{name}}, welcome to {{config.businessName}}!\n\nHow can we help you today?",
      buttons: [
        { id: "book", title: "Book Appointment" },
        { id: "services", title: "{{config.docBtn}}" },
        { id: "human", title: "Talk to Reception" },
      ],
      routes: { book: "ask_concern", services: "send_services", human: "handover" },
      score: 10,
      followUp: {
        afterMinutes: 90,
        text: "Hi {{name}}, would you still like to book an appointment with {{config.businessName}}?",
        template: { name: "lead_follow_up", language: "en", category: "utility", params: [] },
      },
    },
    send_services: {
      kind: "send",
      text: "Here are our treatments, consultation details, and fee guide.",
      sendDocuments: true,
      document: { url: "{{config.priceListUrl}}", filename: "Services-Guide.pdf" },
      score: 10,
      next: "after_services",
    },
    after_services: {
      kind: "ask",
      text: "Would you like to book a consultation now?",
      buttons: [
        { id: "book", title: "Book Appointment" },
        { id: "done", title: "Maybe Later" },
      ],
      routes: { book: "ask_concern", done: "thanks" },
    },
    ask_concern: {
      kind: "ask",
      text: "What treatment or consultation are you looking for? (e.g. Dental checkup, Lab test, General consult)",
      saveAs: "consultation_type",
      score: 10,
      next: "ask_slot",
    },
    ask_slot: {
      kind: "ask",
      text: "Great! What day and time works best for your visit? (e.g. \"Tomorrow 10:30 AM\")",
      saveAs: "preferred_slot",
      next: "confirmed",
      followUp: {
        afterMinutes: 120,
        text: "Hi {{name}}, please share a preferred day & time so we can reserve your appointment.",
      },
    },
    confirmed: {
      kind: "send",
      text:
        "Thank you {{name}}! We've noted your request for \"{{fields.consultation_type}}\" at \"{{fields.preferred_slot}}\". Our front desk will confirm your slot here shortly.",
      score: 30,
      notifyTeam: true,
      next: "thanks",
    },
    handover: {
      kind: "handover",
      text: "Connecting you to our reception desk now. Someone will reply shortly.",
    },
    thanks: {
      kind: "end",
      text: "Thank you for choosing {{config.businessName}}. Reply anytime if you need to reschedule or ask a question.",
    },
  },
});

const ecommerceCodTemplate: FunnelDefinition = FunnelDefinitionSchema.parse({
  key: "ecommerce-cod",
  name: "COD Order Confirmation",
  start: "confirm_order",
  handoverStep: "handover",
  steps: {
    confirm_order: {
      kind: "ask",
      text:
        "Hi {{name}}, thanks for ordering from {{config.businessName}}!\n\nPlease confirm your Cash-on-Delivery order so we can dispatch it right away.",
      buttons: [
        { id: "confirm", title: "Confirm Order" },
        { id: "address", title: "Update Address" },
        { id: "cancel", title: "Cancel Order" },
      ],
      routes: { confirm: "order_confirmed", address: "ask_address", cancel: "ask_cancel_reason" },
      score: 10,
      followUp: {
        afterMinutes: 60,
        text: "Hi {{name}}, quick reminder to confirm your COD order with {{config.businessName}} so dispatch isn't delayed.",
        template: { name: "lead_follow_up", language: "en", category: "utility", params: [] },
      },
    },
    order_confirmed: {
      kind: "send",
      text: "Confirmed! Your order with {{config.businessName}} is queued for dispatch. We'll share tracking updates here.",
      score: 30,
      notifyTeam: true,
      next: "thanks",
    },
    ask_address: {
      kind: "ask",
      text: "Please reply with your updated delivery address and landmark.",
      saveAs: "updated_address",
      next: "address_saved",
    },
    address_saved: {
      kind: "send",
      text: "Got it! We've updated your address to \"{{fields.updated_address}}\" and notified our dispatch team.",
      score: 20,
      notifyTeam: true,
      next: "thanks",
    },
    ask_cancel_reason: {
      kind: "ask",
      text: "No problem. Could you share a quick reason so we can improve?",
      saveAs: "cancel_reason",
      next: "cancelled",
    },
    cancelled: {
      kind: "send",
      text: "We've logged your cancellation request (\"{{fields.cancel_reason}}\"). Our support team will confirm shortly.",
      notifyTeam: true,
      next: "thanks",
    },
    handover: {
      kind: "handover",
      text: "Connecting you to our order support team now.",
    },
    thanks: {
      kind: "end",
      text: "Thanks for shopping with {{config.businessName}}. Message us anytime if you need help!",
    },
  },
});

const realEstateVisitTemplate: FunnelDefinition = FunnelDefinitionSchema.parse({
  key: "realestate-visit",
  name: "Real Estate Site Visit",
  start: "welcome",
  handoverStep: "handover",
  steps: {
    welcome: {
      kind: "ask",
      text:
        "Hi {{name}}, thanks for your interest in {{config.businessName}}!\n\nWhat are you looking for?",
      buttons: [
        { id: "visit", title: "Book Site Visit" },
        { id: "brochure", title: "{{config.docBtn}}" },
        { id: "human", title: "Talk to Advisor" },
      ],
      routes: { visit: "ask_budget", brochure: "send_brochure", human: "handover" },
      score: 10,
      followUp: {
        afterMinutes: 90,
        text: "Hi {{name}}, would you like our floor plans/brochure or a guided site visit?",
        template: { name: "lead_follow_up", language: "en", category: "utility", params: [] },
      },
    },
    send_brochure: {
      kind: "send",
      text: "Here is the project brochure and pricing details.",
      sendDocuments: true,
      document: { url: "{{config.priceListUrl}}", filename: "Project-Brochure.pdf" },
      score: 15,
      next: "after_brochure",
    },
    after_brochure: {
      kind: "ask",
      text: "Would you like to schedule a site visit with our property advisor?",
      buttons: [
        { id: "visit", title: "Book Site Visit" },
        { id: "done", title: "Not Right Now" },
      ],
      routes: { visit: "ask_budget", done: "thanks" },
    },
    ask_budget: {
      kind: "ask",
      text: "What configuration & budget range are you considering? (e.g. \"2 BHK, 60-80L\" or \"Plot, 40L\")",
      saveAs: "budget_preference",
      score: 15,
      next: "ask_visit_time",
    },
    ask_visit_time: {
      kind: "ask",
      text: "Which day and time works best for your site visit? (e.g. \"Saturday 11 AM\")",
      saveAs: "visit_time",
      next: "visit_booked",
      followUp: {
        afterMinutes: 120,
        text: "Hi {{name}}, let us know a convenient day & time for your site visit.",
      },
    },
    visit_booked: {
      kind: "send",
      text:
        "Awesome {{name}}! We've noted \"{{fields.budget_preference}}\" and your preferred visit at \"{{fields.visit_time}}\". Our advisor will confirm shortly.",
      score: 35,
      notifyTeam: true,
      next: "thanks",
    },
    handover: {
      kind: "handover",
      text: "Connecting you with a property advisor now. They'll reply here shortly.",
    },
    thanks: {
      kind: "end",
      text: "Thank you for contacting {{config.businessName}}. Reply anytime for floor plans or availability!",
    },
  },
});

const educationAdmissionTemplate: FunnelDefinition = FunnelDefinitionSchema.parse({
  key: "education-admission",
  name: "Education & Counseling",
  start: "welcome",
  handoverStep: "handover",
  steps: {
    welcome: {
      kind: "ask",
      text:
        "Hi {{name}}, welcome to {{config.businessName}}!\n\nHow can we help you get started?",
      buttons: [
        { id: "brochure", title: "{{config.docBtn}}" },
        { id: "counsel", title: "Book Counseling" },
        { id: "human", title: "Ask a Counselor" },
      ],
      routes: { brochure: "send_brochure", counsel: "ask_course", human: "handover" },
      score: 10,
      followUp: {
        afterMinutes: 60,
        text: "Hi {{name}}, would you like our course brochure or a quick counseling call?",
        template: { name: "lead_follow_up", language: "en", category: "utility", params: [] },
      },
    },
    send_brochure: {
      kind: "send",
      text: "Here are our course details, syllabus, and fee structure.",
      sendDocuments: true,
      document: { url: "{{config.priceListUrl}}", filename: "Course-Brochure.pdf" },
      score: 10,
      next: "after_brochure",
    },
    after_brochure: {
      kind: "ask",
      text: "Would you like a free counseling session to pick the right batch?",
      buttons: [
        { id: "counsel", title: "Book Counseling" },
        { id: "done", title: "That's All" },
      ],
      routes: { counsel: "ask_course", done: "thanks" },
    },
    ask_course: {
      kind: "ask",
      text: "Which course or program are you interested in?",
      saveAs: "course_interest",
      score: 15,
      next: "ask_time",
    },
    ask_time: {
      kind: "ask",
      text: "What day and time works best for a 10-minute counseling call?",
      saveAs: "preferred_time",
      next: "booked",
    },
    booked: {
      kind: "send",
      text:
        "Thanks {{name}}! We've noted your interest in \"{{fields.course_interest}}\" for \"{{fields.preferred_time}}\". Our counselor will reach out shortly.",
      score: 30,
      notifyTeam: true,
      next: "thanks",
    },
    handover: {
      kind: "handover",
      text: "Connecting you to an academic counselor now.",
    },
    thanks: {
      kind: "end",
      text: "Thank you for reaching out to {{config.businessName}}. Reply anytime with questions!",
    },
  },
});

const b2bDemoTemplate: FunnelDefinition = FunnelDefinitionSchema.parse({
  key: "b2b-demo",
  name: "B2B & SaaS Demo Booking",
  start: "welcome",
  handoverStep: "handover",
  steps: {
    welcome: {
      kind: "ask",
      text:
        "Hi {{name}}, thanks for reaching out to {{config.businessName}}!\n\nHow would you like to explore our solution?",
      buttons: [
        { id: "demo", title: "Book a Demo" },
        { id: "deck", title: "{{config.docBtn}}" },
        { id: "sales", title: "Talk to Sales" },
      ],
      routes: { demo: "ask_company", deck: "send_deck", sales: "handover" },
      score: 10,
      followUp: {
        afterMinutes: 120,
        text: "Hi {{name}}, would you like our product overview deck or a quick live demo?",
        template: { name: "lead_follow_up", language: "en", category: "utility", params: [] },
      },
    },
    send_deck: {
      kind: "send",
      text: "Here is our product overview and pricing deck.",
      sendDocuments: true,
      document: { url: "{{config.priceListUrl}}", filename: "Product-Deck.pdf" },
      score: 15,
      next: "after_deck",
    },
    after_deck: {
      kind: "ask",
      text: "Ready to see it tailored to your team?",
      buttons: [
        { id: "demo", title: "Book a Demo" },
        { id: "done", title: "Later, Thanks" },
      ],
      routes: { demo: "ask_company", done: "thanks" },
    },
    ask_company: {
      kind: "ask",
      text: "What is your company name and approximate team size?",
      saveAs: "company_info",
      score: 15,
      next: "ask_slot",
    },
    ask_slot: {
      kind: "ask",
      text: "When works best for a 15-minute live demo? (e.g. \"Thursday 3 PM\")",
      saveAs: "demo_slot",
      next: "demo_booked",
    },
    demo_booked: {
      kind: "send",
      text:
        "Thanks {{name}}! We've logged your demo request ({{fields.company_info}}) for \"{{fields.demo_slot}}\". Our solutions specialist will confirm here shortly.",
      score: 35,
      notifyTeam: true,
      next: "thanks",
    },
    handover: {
      kind: "handover",
      text: "Connecting you to our sales team now. They'll reply shortly.",
    },
    thanks: {
      kind: "end",
      text: "Thanks for connecting with {{config.businessName}}. Reply anytime if you have questions.",
    },
  },
});

export const TEMPLATE_CATALOG: TemplatePack[] = [
  {
    key: "lead-reply",
    name: "Lead Reply",
    industry: "Services & Local Business",
    tagline: "Instant reply → Price list / Call booking → Team alert",
    description: "Versatile starter funnel that shares your price list or brochures, books a call, scores leads, and nudges non-responders.",
    defaultConfig: leadReplyDefaultConfig,
    definition: leadReplyTemplate,
  },
  {
    key: "clinic-appointment",
    name: "Clinic Appointment Booking",
    industry: "Clinics & Diagnostics",
    tagline: "Consultation intake → Preferred slot → Reception confirmation",
    description: "Qualifies patient inquiries, shares treatment/fee guides, captures preferred visit slots, and notifies the front desk.",
    defaultConfig: { businessName: "our clinic", docBtn: "View Treatments", documentIds: "", priceListUrl: "" },
    definition: clinicAppointmentTemplate,
  },
  {
    key: "ecommerce-cod",
    name: "COD Order Confirmation",
    industry: "E-commerce & D2C",
    tagline: "Confirm COD → Update address or capture cancellation reason",
    description: "Reduces RTO by confirming Cash-on-Delivery orders over WhatsApp with one-tap confirmation, address updates, and reminders.",
    defaultConfig: { businessName: "our store", docBtn: "View Catalogue", documentIds: "", priceListUrl: "" },
    definition: ecommerceCodTemplate,
  },
  {
    key: "realestate-visit",
    name: "Real Estate Site Visit",
    industry: "Real Estate",
    tagline: "Brochure delivery → Budget qualification → Site visit slot",
    description: "Shares project brochures, qualifies buyer budget & configuration, and schedules guided site visits with advisor alerts.",
    defaultConfig: { businessName: "our team", docBtn: "Send Brochure", documentIds: "", priceListUrl: "" },
    definition: realEstateVisitTemplate,
  },
  {
    key: "education-admission",
    name: "Education & Counseling",
    industry: "Education & Coaching",
    tagline: "Course brochure → Program interest → Counseling call",
    description: "Sends syllabus/fee brochures, captures target course interest, and schedules counseling calls for prospective students.",
    defaultConfig: { businessName: "our institute", docBtn: "Course Brochure", documentIds: "", priceListUrl: "" },
    definition: educationAdmissionTemplate,
  },
  {
    key: "b2b-demo",
    name: "B2B & SaaS Demo Booking",
    industry: "B2B & Manufacturing",
    tagline: "Product deck → Company qualification → Live demo slot",
    description: "Qualifies B2B prospects by company and team size, shares your product deck, and books live demos with sales alerts.",
    defaultConfig: { businessName: "our team", docBtn: "Product Deck", documentIds: "", priceListUrl: "" },
    definition: b2bDemoTemplate,
  },
];

export const TEMPLATE_BY_KEY = new Map<string, TemplatePack>(TEMPLATE_CATALOG.map((t) => [t.key, t]));

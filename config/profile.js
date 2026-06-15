/**
 * Your freelancer profile — the AI uses this to write tailored pitches.
 * Edit every section to match your real experience and portfolio.
 */

export const PROFILE = {
  name: process.env.FREELANCER_NAME || "Vishal",
  experienceYears: parseInt(process.env.FREELANCER_EXPERIENCE_YEARS || "3"),
  hourlyRate: parseInt(process.env.HOURLY_RATE_USD || "25"),
  timezone: process.env.TIMEZONE || "Asia/Kolkata",

  headline:
    "Full-Stack & AI Automation Developer — React · Node · Python · Flutter",

  bio: `I'm a full-stack developer with ${process.env.FREELANCER_EXPERIENCE_YEARS || 3}+ years building production-ready web apps, mobile apps, and AI-powered automations. I've shipped projects for clients across fintech, e-commerce, SaaS, and social media automation. I focus on clean code, fast delivery, and clear communication.`,

  skills: {
    frontend: ["React", "Next.js", "TypeScript", "TailwindCSS", "Redux"],
    backend: ["Node.js", "Express", "FastAPI", "Python", "REST APIs", "GraphQL"],
    mobile: ["Flutter", "React Native"],
    databases: ["PostgreSQL", "MongoDB", "Redis", "Supabase", "Firebase"],
    ai_automation: [
      "OpenAI GPT-4",
      "LangChain",
      "Puppeteer / Playwright",
      "n8n",
      "Zapier",
      "Web Scraping",
      "Instagram / Social Media Bots",
    ],
    devops: ["Docker", "Nginx", "GitHub Actions", "Vercel", "Railway", "AWS S3"],
  },

  portfolioHighlights: [
    {
      title: "Instagram Auto-Posting System",
      description:
        "Built a full automation pipeline that schedules, generates captions with AI, and posts reels & stories to Instagram at scale.",
      techStack: ["Node.js", "OpenAI", "Puppeteer", "Cron"],
    },
    {
      title: "Social Media Shorts Generator",
      description:
        "Created an automated YouTube/TikTok Shorts generation tool using AI script writing and video rendering.",
      techStack: ["Python", "FFmpeg", "OpenAI", "React"],
    },
    {
      title: "Full-Stack SaaS Dashboard",
      description:
        "Designed and deployed a multi-tenant SaaS dashboard with role-based access control, payments, and analytics.",
      techStack: ["Next.js", "Node.js", "PostgreSQL", "Stripe"],
    },
  ],

  usp: [
    "Fast turnaround — I deliver MVPs in days, not weeks",
    "AI & automation specialist — I build tools that save 10x manual effort",
    "Clear daily updates and milestone-based delivery",
    "Intermediate developer with real shipped projects, not theory",
  ],

  preferredProjectTypes: [
    "Web app development (React/Next.js + Node/Python)",
    "REST API / backend development",
    "Mobile app (Flutter / React Native)",
    "AI chatbots and automation scripts",
    "Web scraping and data pipelines",
    "Social media automation tools",
  ],

  languages: ["English (Fluent)", "Hindi (Native)"],
};

export const PITCH_CONSTRAINTS = {
  maxWords: 200,
  tone: "professional yet friendly",
  alwaysInclude: ["relevant skill match", "one portfolio example", "CTA"],
  neverInclude: ["generic templates", "salary negotiation upfront", "desperate language"],
};

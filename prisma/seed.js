// prisma/seed.js
import prismaPkg from '@prisma/client';
const { PrismaClient } = prismaPkg;
const prisma = new PrismaClient();

async function main() {
  await prisma.faq.createMany({
    data: [
      { question: "What are the symptoms of malaria?", answer: "Fever, chills, headache, nausea.", language: "en", source: "local" },
      { question: "What is diabetes?", answer: "A metabolic disorder with high blood sugar levels.", language: "en", source: "local" }
    ],
    skipDuplicates: true
  });
  console.log("Seeded FAQ");
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });

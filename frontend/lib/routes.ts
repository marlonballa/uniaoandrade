export type SiteRoute = {
  href: string;
  label: string;
  title: string;
  description: string;
};

export const ROUTES: SiteRoute[] = [
  {
    href: "/",
    label: "Início",
    title: "Taekwondo e Artes Marciais em Catanduva",
    description:
      "Escola de Taekwondo e artes marciais em Catanduva desde 2001. Aulas para crianças e adultos, defesa pessoal real e tradição Kukkiwon. Aula experimental gratuita.",
  },
  {
    href: "/taekwondo-catanduva",
    label: "Taekwondo",
    title: "Taekwondo em Catanduva",
    description:
      "Aulas de Taekwondo Kukkiwon Old School em Catanduva, com Mestre Evandro Andrade (4º Dan). Método, turmas, horários e aula experimental gratuita.",
  },
  {
    href: "/taekwondo-infantil-catanduva",
    label: "Infantil",
    title: "Taekwondo Infantil em Catanduva",
    description:
      "Taekwondo para crianças em Catanduva: disciplina, coordenação e segurança, no ritmo de cada criança. Veja idade ideal e agende uma aula experimental gratuita.",
  },
  {
    href: "/taekwondo-adulto-catanduva",
    label: "Adulto",
    title: "Taekwondo para Adultos em Catanduva",
    description:
      "Taekwondo para adultos em Catanduva, sem idade limite e no seu ritmo. Nunca é tarde para começar. Turmas de iniciantes a graduados. Aula experimental gratuita.",
  },
  {
    href: "/sobre",
    label: "Sobre",
    title: "Sobre a União Andrade",
    description:
      "Conheça a história da União Andrade, a trajetória do Mestre Evandro Andrade (4º Dan) e a equipe de Kyosanim que ensina Taekwondo em Catanduva desde 2001.",
  },
  {
    href: "/contato",
    label: "Contato",
    title: "Contato e Endereço",
    description:
      "Endereço, telefone e horários da União Andrade em Catanduva. Fale pelo WhatsApp ou Instagram e agende sua aula experimental gratuita de Taekwondo.",
  },
  {
    href: "/open-andrade",
    label: "Open Andrade",
    title: "Inscrições para o Open Andrade de Taekwondo",
    description:
      "Nosso Torneio Interno Open Andrade de Taekwondo será em 15 de novembro de 2026, às 9h. Inscrições até 8 de novembro, às 23h59. Taxa de R$ 30,00 para uma modalidade ou R$ 45,00 para as duas.",
  },
  {
    href: "/academia-de-lutas-catanduva",
    label: "Academia de Lutas",
    title: "Academia de Lutas em Catanduva",
    description:
      "Procurando uma academia de lutas em Catanduva? Somos especializados em Taekwondo: luta, defesa pessoal e tradição desde 2001. Aula experimental gratuita.",
  },
  {
    href: "/artes-marciais-catanduva",
    label: "Artes Marciais",
    title: "Artes Marciais em Catanduva",
    description:
      "Escola de artes marciais em Catanduva com tradição desde 2001. Técnica, disciplina, graduação e defesa pessoal através do Taekwondo Kukkiwon Old School.",
  },
  {
    href: "/defesa-pessoal-catanduva",
    label: "Defesa Pessoal",
    title: "Defesa Pessoal em Catanduva",
    description:
      "Defesa pessoal real em Catanduva através do Taekwondo Kukkiwon Old School: técnicas aplicáveis e progressão gradual. Aula experimental gratuita.",
  },
  {
    href: "/equipe",
    label: "Equipe",
    title: "Equipe de Instrutores",
    description:
      "Conheça o Mestre Evandro Andrade (4º Dan) e a equipe de Kyosanim, Joildo, Gustavo, Nayara e Ritinha, que ensina Taekwondo na União Andrade, em Catanduva.",
  },
  {
    href: "/graduacao",
    label: "Graduação",
    title: "Central de Graduação",
    description:
      "Conteúdo oficial e cumulativo dos exames de faixa da União Andrade em Catanduva, organizado por graduação e categoria técnica.",
  },
  {
    href: "/graduacao/treinar",
    label: "Treinar",
    title: "Treinar para o exame de graduação",
    description:
      "Treine em blocos rápidos e faça o Teste de Assimilação da sua faixa, com os mesmos movimentos do exame de graduação da União Andrade.",
  },
  {
    href: "/blog",
    label: "Blog",
    title: "Blog",
    description:
      "Artigos sobre Taekwondo infantil, Taekwondo para adultos e a técnica do Taekwondo Kukkiwon Old School, escritos pela União Andrade em Catanduva.",
  },
];

export function getRoute(href: string): SiteRoute {
  const route = ROUTES.find((r) => r.href === href);
  if (!route) {
    throw new Error(`Rota não encontrada em lib/routes.ts: ${href}`);
  }
  return route;
}

const P0_HREFS = [
  "/taekwondo-catanduva",
  "/taekwondo-infantil-catanduva",
  "/taekwondo-adulto-catanduva",
  "/sobre",
  "/contato",
];

// Nav principal: páginas P0 + Central de Graduação + acesso direto ao blog.
export const NAV_LINKS = ROUTES.filter(
  (r) => P0_HREFS.includes(r.href) || r.href === "/graduacao" || r.href === "/blog",
);

// Nav do rodapé: as páginas P0 + Artes Marciais (única página P1 com link no rodapé) + Graduação + Blog.
export const FOOTER_LINKS = ROUTES.filter(
  (r) =>
    P0_HREFS.includes(r.href) ||
    r.href === "/artes-marciais-catanduva" ||
    r.href === "/graduacao" ||
    r.href === "/blog" ||
    r.href === "/open-andrade",
);

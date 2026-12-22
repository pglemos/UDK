-- Notícias da temporada 2026 e das inscrições 2027, a partir dos resultados oficiais.

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'resultado-1a-etapa-endurance-2026', 'Matteo Rinoldi vence a Endurance de abertura', '{"body": "Matteo Rinoldi venceu a primeira etapa do Ultras do Kart 2026, disputada em 18 de agosto no Kartódromo Internacional de Betim.\n\nNa classificação geral, André Felisberto foi o segundo, Gegela o terceiro, Bernardo Thadeu o quarto e Marcelo Augusto o quinto.\n\nO resultado oficial foi retificado e está disponível na página de resultados."}'::jsonb, 'published', timestamptz '2026-08-19 12:00:00-03:00', 'news', 'A primeira etapa de 2026 teve prova de resistência no traçado 01 invertido com chicane.', 'Etapa', '/media/official/home/hero-desktop.webp', 'A primeira etapa de 2026 teve prova de resistência no traçado 01 invertido com chicane.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'resultado-1a-etapa-endurance-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'resultado-2a-etapa-2026', 'André Felisberto vence as duas corridas da 2ª etapa', '{"body": "André Felisberto venceu as duas corridas da 2ª etapa, em 8 de setembro. Lucas Rabelo terminou em segundo nas duas.\n\nNa corrida 1, Fábio Filho completou o pódio, seguido por Pablo Fonseca e Alexandre Janotti.\n\nNa corrida 2, o terceiro foi Arthur, seguido por Marcelo Augusto e Bernardo Thadeu.\n\nNa tomada de tempo, os mais rápidos foram Bernardo Thadeu na corrida 1 e André Felisberto na corrida 2."}'::jsonb, 'published', timestamptz '2026-09-09 12:00:00-03:00', 'news', 'Corridas noturnas em 8 de setembro, no traçado 02 normal e invertido.', 'Etapa', '/media/official/galeria/2026-setembro/221.webp', 'Corridas noturnas em 8 de setembro, no traçado 02 normal e invertido.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'resultado-2a-etapa-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'resultado-3a-etapa-2026', 'Felisberto repete a dose na 3ª etapa', '{"body": "André Felisberto foi o mais rápido nas duas tomadas de tempo e venceu as duas corridas da 3ª etapa, no traçado 05 normal e invertido.\n\nNa corrida 1, Lucas Rabelo foi o segundo, Vitor Hugo o terceiro, Saulo Vieira o quarto e Rafael Soares o quinto.\n\nNa corrida 2, Matteo Rinoldi chegou em segundo, Agenor Jr. em terceiro, Marcelo Augusto em quarto e Bernardo Thadeu em quinto."}'::jsonb, 'published', timestamptz '2026-10-14 12:00:00-03:00', 'news', 'André Felisberto foi o mais rápido nas tomadas de tempo e venceu as duas corridas de 13 de outubro.', 'Etapa', '/media/official/home/hero-desktop.webp', 'André Felisberto foi o mais rápido nas tomadas de tempo e venceu as duas corridas de 13 de outubro.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'resultado-3a-etapa-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'resultado-4a-etapa-2026', 'Lucas Rabelo e André Felisberto dividem as vitórias da 4ª etapa', '{"body": "Lucas Rabelo venceu a corrida 1 da 4ª etapa. Gegela foi o segundo, Alexandre Janotti o terceiro, Vitor Hugo o quarto e Anderson Silveira o quinto.\n\nAndré Felisberto venceu a corrida 2, com Lucas Rabelo em segundo, Rafael Soares em terceiro, Matteo Rinoldi em quarto e Vitor Hugo em quinto.\n\nNas tomadas de tempo, Alexandre Janotti foi o mais rápido na corrida 1 e André Felisberto na corrida 2."}'::jsonb, 'published', timestamptz '2026-11-11 12:00:00-03:00', 'news', 'Cada um venceu uma das corridas de 10 de novembro, no traçado 11 normal e invertido.', 'Etapa', '/media/official/home/hero-desktop.webp', 'Cada um venceu uma das corridas de 10 de novembro, no traçado 11 normal e invertido.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'resultado-4a-etapa-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'resultado-final-endurance-2026', 'Marcelo Augusto vence a Final Endurance', '{"body": "Marcelo Augusto venceu a Final Endurance, quinta e última etapa de 2026, no traçado 01 invertido com chicane.\n\nAndré Felisberto terminou em segundo, Anderson Silveira em terceiro, Lucas Guimarães em quarto e Lucas Rabelo em quinto.\n\nO mais rápido na tomada de tempo foi Guilherme Faria."}'::jsonb, 'published', timestamptz '2026-12-12 18:00:00-03:00', 'news', 'A prova de resistência de 12 de dezembro encerrou a temporada em Betim.', 'Etapa', '/media/official/galeria/2026-final/02.webp', 'A prova de resistência de 12 de dezembro encerrou a temporada em Betim.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'resultado-final-endurance-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'campeoes-udk-2026', 'André Felisberto e Arthur são os campeões de 2026', '{"body": "André Felisberto é o campeão da Ultras Insanos em 2026, com 497 pontos. Lucas Rabelo ficou em segundo, com 468, e Marcelo Augusto em terceiro, com 436. Gegela, com 424, e Agenor Jr., com 415, completam os cinco primeiros.\n\nNa Ultras Rápidos, o título é de Arthur, com 410 pontos. Bernardo Ferreira Duarte somou 385 e Raphael Werner 374. Marcos Felipe, com 361, e Guilherme Faria, com 360, fecham os cinco primeiros.\n\nA classificação completa está na página de classificação."}'::jsonb, 'published', timestamptz '2026-12-13 12:00:00-03:00', 'news', 'André Felisberto leva a categoria Ultras Insanos e Arthur a Ultras Rápidos.', 'Campeonato', '/media/official/galeria/2026-final/09.webp', 'André Felisberto leva a categoria Ultras Insanos e Arthur a Ultras Rápidos.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'campeoes-udk-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'fotos-e-videos-2026', 'Fotos e vídeos de 2026 já estão no site', '{"body": "A nova página de fotos reúne os álbuns da Final Endurance e da 2ª etapa, com opção de baixar cada imagem.\n\nTambém estão lá os vídeos das corridas e os depoimentos dos pilotos. Acesse pelo menu, em Fotos."}'::jsonb, 'published', timestamptz '2026-12-22 12:00:00-03:00', 'news', 'Álbuns da Final Endurance e da 2ª etapa, além de vídeos e depoimentos.', 'Comunicado', '/media/official/galeria/2026-final/01.webp', 'Álbuns da Final Endurance e da 2ª etapa, além de vídeos e depoimentos.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'fotos-e-videos-2026')
limit 1;

insert into public.cms_pages (championship_id, slug, title, content, status, published_at, kind, summary, category, cover_image_url, seo_description)
select c.championship_id, 'inscricoes-2027-abertas', 'Inscrições para 2027 estão abertas', '{"body": "Estão abertas as inscrições do Campeonato Ultras do Kart para o 1º semestre de 2027.\n\nA taxa de inscrição é de R$ 450, paga por Pix ou cartão. O valor das corridas não está incluído e é pago diretamente ao kartódromo.\n\nSão 60 vagas, preenchidas por inscrições pagas. A inscrição é feita pelo site, na página de inscrição."}'::jsonb, 'published', timestamptz '2026-12-22 13:00:00-03:00', 'news', 'A taxa de inscrição do 1º semestre de 2027 é de R$ 450 e o grid tem 60 vagas.', 'Comunicado', '/media/official/galeria/2026-final/04.webp', 'A taxa de inscrição do 1º semestre de 2027 é de R$ 450 e o grid tem 60 vagas.'
from public.cms_pages c
where c.slug = 'calendario-oficial-udk-2026' and c.deleted_at is null
  and not exists (select 1 from public.cms_pages p where p.slug = 'inscricoes-2027-abertas')
limit 1;

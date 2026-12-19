// Edu_REDE — Gestão Escolar (adaptação do sistema da Livraria Editora Adventista, de Valentino Canguele).

/**
 * O nome da escola quando o painel ainda não tem nenhum. O verdadeiro escreve-se no painel, em
 * Configurações → Nome da escola (site_settings.site_name), e é esse que vai para os emails, as
 * notificações, os SMS e o assistente. Sem dependências: os módulos pequenos (fcm, apns…)
 * importam-no sem arrastar o resto.
 */
export const DEFAULT_SITE_NAME = "Colégio Adventista do Huambo";

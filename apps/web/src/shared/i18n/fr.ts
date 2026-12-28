import type {
  ActivationState,
  FollowUpOutcome,
  FollowUpType,
  OnboardingItem,
  PersonaRole,
} from "#src/generated/graphql/graphql";
import type { Format, Noun } from "#src/shared/format";
import type { RequestFailureKind } from "#src/shared/graphql-client";
import type { Locale } from "./locales";
import type {
  BookingPaceFacts,
  ProvisionalActivationLostFacts,
  ReasonText,
} from "./reason-facts";

// The reference catalog: its shape is the Messages type every other locale satisfies. Its terms
// are the _French_ labels of GLOSSARY.md.
export const createFrench = (format: Format) => {
  const nouns = {
    day: { one: "jour", other: "jours" },
    restaurant: { one: "restaurant", other: "restaurants" },
    seatedBooking: {
      one: "réservation honorée",
      other: "réservations honorées",
    },
    photo: { one: "photo", other: "photos" },
    weekendSlot: { one: "créneau le week-end", other: "créneaux le week-end" },
    lateNoShow: {
      one: "no-show signalé en retard",
      other: "no-shows signalés en retard",
    },
    dayLeft: { one: "jour restant", other: "jours restants" },
    overdueRestaurant: {
      one: "restaurant en retard",
      other: "restaurants en retard",
    },
  } satisfies Record<string, Noun>;

  const typeLabels = {
    CALL: "Appel",
    EMAIL: "E-mail",
  } satisfies Record<FollowUpType, string>;
  const outcomeLabels = {
    REACHED: "Joint",
    NOT_REACHED: "Non joint",
  } satisfies Record<FollowUpOutcome, string>;

  // A change of rates, in percentage points: "+25,7 pts", "-15 pts".
  const signedPoints = (change: number) =>
    `${change > 0 ? "+" : ""}${format.number(change * 100)} pts`;

  return {
    nouns,
    localeNames: { fr: "Français", en: "English" } satisfies Record<
      Locale,
      string
    >,
    localePicker: { label: "Langue" },
    apiWakeUp: {
      loading: "Chargement en cours",
      title: "Le serveur de démo se réveille",
      body: "L'API est hébergée sur l'offre gratuite de Render : elle s'endort après quinze minutes sans visite et redémarre en une minute environ. La page s'affichera d'elle-même, inutile de recharger.",
      elapsed: (seconds: number) =>
        `Réveil en cours depuis ${format.seconds(seconds)}`,
    },
    failures: {
      retry: "Réessayer",
      reload: "Recharger la page",
      kinds: {
        unreachable:
          "L'API ne répond pas. Sur le plan gratuit de Render, elle se réveille en une minute environ : réessayez.",
        unauthenticated:
          "Cette persona n'est plus reconnue par l'API. Changez de persona.",
        forbidden: "Le rôle de cette persona ne donne pas accès à cette vue.",
        unexpected:
          "Une erreur inattendue s'est produite. Réessayez ; si elle persiste, elle est dans les journaux de l'API.",
      } satisfies Record<RequestFailureKind, string>,
      viewCrashTitle: "Cette vue a rencontré une erreur",
      viewCrashBody:
        "Le reste du cockpit fonctionne. Réessayez d'afficher cette vue.",
      appCrashTitle: "Le cockpit a rencontré une erreur",
      appCrashBody: "Rechargez la page pour repartir de zéro.",
    },
    personas: {
      title: "Cockpit d'activation",
      intro:
        "Choisissez une persona pour voir le cockpit comme elle. Tablée, ses équipes et ses restaurants sont fictifs.",
      loadError: "Les personas n'ont pas pu être chargées",
      currentLoadError: "Votre persona n'a pas pu être chargée",
      switch: "Changer de persona",
      roles: {
        ACCOUNT_MANAGER: { one: "Account manager", other: "Account managers" },
        TEAM_LEAD: { one: "Team lead", other: "Team leads" },
        HEAD_OF_SALES: { one: "Head of sales", other: "Head of sales" },
        ONBOARDING_TEAM: {
          one: "Équipe onboarding",
          other: "Équipe onboarding",
        },
      } satisfies Record<PersonaRole, Noun>,
      roleSummaries: {
        ACCOUNT_MANAGER:
          "Appelle les restaurants live de son portefeuille, en commençant par sa liste d'appels du jour.",
        TEAM_LEAD:
          "Suit les relances de son équipe, les cohortes et la qualité des données.",
        HEAD_OF_SALES:
          "Voit les deux équipes comme un team lead voit la sienne.",
        ONBOARDING_TEAM:
          "Lit les restaurants bloqués et ce qu'il manque à chacun pour passer live.",
      } satisfies Record<PersonaRole, string>,
    },
    dataFreshness: {
      noDataTitle: "Pas encore de données",
      noDataBody: "Le batch de nuit n'a pas encore synchronisé le cockpit.",
      description: ({
        asOfDay,
        syncedAt,
      }: {
        readonly asOfDay: string | null;
        readonly syncedAt: string;
      }) =>
        `Données ${asOfDay === null ? "d'une synchronisation vide" : `du ${format.day(asOfDay)}`}, synchronisées le ${format.instant(syncedAt)} (Paris).`,
      staleTitle: "Les données ont plus de 36 heures",
      staleBody:
        "Un restaurant a peut-être déjà corrigé ce que disent ses raisons.",
    },
    tabs: {
      callList: "Liste d'appels",
      portfolio: "Portefeuille",
      team: "Équipe",
      cohorts: "Cohortes",
      dataQuality: "Qualité des données",
    },
    activation: {
      states: {
        ACTIVATED: "Activé",
        NOT_ACTIVATED: "Non activé",
      } satisfies Record<ActivationState, string>,
      churned: "Résilié",
      provisional: "Provisoire",
      provisionalHint:
        "Provisoire : un no-show signalé en retard peut encore la changer jusqu'au jour 37",
    },
    callList: {
      loading: "Chargement de la liste d'appels",
      loadError: "La liste d'appels n'a pas pu être chargée",
      emptyTitle: "Aucun restaurant à appeler",
      emptyBody: "Aucun restaurant de votre portefeuille n'est à risque.",
      liveFor: (days: number) =>
        `En ligne depuis ${format.count(days, nouns.day)}`,
      seatedBookings: (count: number) =>
        format.count(count, nouns.seatedBooking),
      daysLeft: (days: number) => format.count(days, nouns.dayLeft),
      score: (score: number) => `Score ${score}`,
      why: "Pourquoi : ",
      filterLabel: "Restaurants affichés",
      filters: { overdue: "À relancer", all: "Tous" },
      noOverdueTitle: "Aucune relance en retard",
      noOverdueBody:
        "Chaque restaurant de votre liste a été relancé ces 7 derniers jours.",
      similarRestaurants: {
        caption: ({
          count,
          area,
        }: {
          readonly count: number;
          readonly area: string;
        }) =>
          `Médiane de ${format.count(count, { one: "restaurant activé", other: "restaurants activés" })} à ${area}, sur leurs 30 premiers jours`,
        notEnough: (area: string) =>
          `Pas assez de restaurants comparables à ${area} pour comparer.`,
        medians: {
          photos: (value: number) => format.count(value, nouns.photo),
          weekendSlots: (value: number) =>
            format.count(value, nouns.weekendSlot),
          seatedBookings: (value: number) =>
            format.count(value, nouns.seatedBooking),
        },
      },
    },
    reasons: {
      bookingPaceBelowTrajectory: (facts: BookingPaceFacts): ReasonText => ({
        explanation: `${format.count(facts.seatedBookingCount, nouns.seatedBooking)} en ${format.count(facts.daysIntoWindow, nouns.day)}, ${format.number(facts.expectedSeatedBookingCount)} attendues pour atteindre ${facts.activationSeatedBookingThreshold} au jour ${facts.activationWindowDays}`,
        action:
          "Trouver les réservations honorées qui manquent : ouvrir des créneaux le week-end, compléter le profil",
      }),
      provisionalActivationLost: (
        facts: ProvisionalActivationLostFacts,
      ): ReasonText => ({
        explanation: `Retombé à ${format.count(facts.seatedBookingCount, nouns.seatedBooking)}, sous ${facts.activationSeatedBookingThreshold}, après ${format.count(facts.lateNoShowCount, nouns.lateNoShow)}`,
        action:
          "Demander comment les no-shows sont gérés : rappels, confirmations, politique d'acompte",
      }),
      noWeekendSlotsOpen: {
        explanation: "Aucun créneau ouvert le week-end",
        action: "Demander d'ouvrir le vendredi soir et le week-end",
      } satisfies ReasonText,
      noMenu: {
        explanation: "Aucun menu publié",
        action: "Demander le menu, avec les prix",
      } satisfies ReasonText,
      noPhotos: {
        explanation: "Aucune photo sur le profil",
        action: "Demander des photos de la salle et de quelques plats",
      } satisfies ReasonText,
      noFollowUpYet: {
        explanation: "Aucune relance enregistrée",
        action: "Appeler le restaurant : personne ne l'a encore relancé",
      } satisfies ReasonText,
    },
    followUps: {
      overdue: "Relance en retard",
      overdueHint: "Aucune relance, aboutie ou non, depuis 7 jours",
      history: "Relances",
      none: "Aucune relance enregistrée.",
      summary: ({
        type,
        outcome,
        accountManagerName,
        followedUpAt,
      }: {
        readonly type: FollowUpType;
        readonly outcome: FollowUpOutcome;
        readonly accountManagerName: string;
        readonly followedUpAt: string;
      }) =>
        `${typeLabels[type]}, ${outcomeLabels[outcome].toLowerCase()}, par ${accountManagerName}, le ${format.instant(followedUpAt)}`,
      record: "Enregistrer une relance",
      formTitle: (restaurantName: string) => `Relance de ${restaurantName}`,
      typeLabel: "Type de relance",
      types: typeLabels,
      outcomeLabel: "Résultat",
      outcomes: outcomeLabels,
      noteLabel: "Note",
      noteWarning:
        "Ni nom ni donnée personnelle : seulement ce qui a été convenu.",
      notePlaceholder: "Menu promis pour vendredi",
      noteLength: (length: number, maxLength: number) =>
        `${format.number(length)} / ${format.number(maxLength)} caractères`,
      submit: "Enregistrer",
      cancel: "Annuler",
      recorded: (restaurantName: string) =>
        `Relance de ${restaurantName} enregistrée`,
      recordedHint: (allFilter: string) =>
        `Le restaurant n'est plus à relancer : il reste dans « ${allFilter} ».`,
      recordError: "La relance n'a pas été enregistrée",
      notInPortfolio: "Ce restaurant n'est pas dans votre portefeuille.",
    },
    drafts: {
      open: "Rédiger un e-mail",
      title: (restaurantName: string) => `E-mail à ${restaurantName}`,
      writing: "Rédaction du brouillon",
      intro:
        "Un brouillon écrit par l'IA à partir des faits calculés. Relisez-le et modifiez-le : c'est vous qui l'envoyez.",
      subjectLabel: "Objet",
      bodyLabel: "Message",
      notStored:
        "Rien n'est enregistré ni envoyé : fermer cette fenêtre efface vos modifications.",
      copy: "Copier",
      copied: "Copié",
      openInMailClient: "Ouvrir dans ma messagerie",
      writeAgain: "Rédiger à nouveau",
      close: "Fermer",
      loadError: "Le brouillon n'a pas pu être rédigé",
      unavailable:
        "Aucun brouillon n'est disponible pour le moment. Réessayez, ou écrivez l'e-mail vous-même.",
      notInCallList: "Ce restaurant n'est pas dans votre liste d'appels.",
    },
    portfolio: {
      loading: "Chargement du portefeuille",
      loadError: "Le portefeuille n'a pas pu être chargé",
      searchLabel: "Rechercher un restaurant",
      searchPlaceholder: "Rechercher un restaurant ou une ville",
      noMatchTitle: "Aucun restaurant trouvé",
      noMatchBody: "Aucun restaurant ne correspond à cette recherche.",
      range: ({
        first,
        last,
        total,
      }: {
        readonly first: number;
        readonly last: number;
        readonly total: number;
      }) =>
        `${format.number(first)}–${format.number(last)} sur ${format.count(total, nouns.restaurant)}`,
      breakdownLabel: "Répartition du portefeuille",
      pagination: {
        label: "Pages du portefeuille",
        previous: "Page précédente",
        next: "Page suivante",
        page: (page: number) => `Page ${page}`,
      },
      groups: {
        all: "Tous",
        not_activated: "Non activés",
        activated: "Activés",
        churned: "Résiliés",
      },
      columns: {
        restaurant: "Restaurant",
        city: "Ville",
        liveSince: "En ligne depuis le",
        seatedBookings: "Réservations honorées",
        activation: "Activation",
      },
    },
    figures: {
      // Announced after a change, which the screen reader otherwise reads as a bare number.
      change: {
        increase: "en hausse",
        decrease: "en baisse",
        neutral: "stable",
      },
    },
    teamView: {
      loading: "Chargement de l'équipe",
      loadError: "L'équipe n'a pas pu être chargée",
      intro:
        "Les restaurants à risque de chaque account manager, ceux de sa liste d'appels : relancés ces 7 derniers jours, ou en retard.",
      teamTitle: (teamLeadName: string) => `Équipe de ${teamLeadName}`,
      stats: {
        atRisk: "À risque",
        followedUp: "Relancés",
        overdue: "En retard",
      },
      noAtRisk: "Aucun restaurant à risque.",
      followedUpRate: (rate: number) =>
        `${format.percent(rate)} relancés sous 7 jours`,
      showOverdue: (count: number) =>
        `Voir ${format.count(count, nouns.overdueRestaurant)}`,
      // Its visible text, then whose: a screen reader hears what a sighted visitor reads.
      openOverdue: (accountManagerName: string, count: number) =>
        `Voir ${format.count(count, nouns.overdueRestaurant)} de ${accountManagerName}`,
    },
    overdueRestaurants: {
      title: (accountManagerName: string) =>
        `Relances en retard de ${accountManagerName}`,
      close: "Fermer",
      loading: "Chargement des restaurants en retard",
      loadError: "Les restaurants en retard n'ont pas pu être chargés",
      notInTeam:
        "Cet account manager n'est pas dans une équipe que vous managez.",
      emptyTitle: "Aucune relance en retard",
      emptyBody:
        "Chaque restaurant à risque de cet account manager a été relancé ces 7 derniers jours.",
      columns: {
        restaurant: "Restaurant",
        score: "Score",
        daysLeft: "Fin de l'engagement",
        lastFollowUp: "Dernière relance",
      },
      neverFollowedUp: "Jamais relancé",
    },
    blockedRestaurants: {
      loading: "Chargement des restaurants bloqués",
      loadError: "Les restaurants bloqués n'ont pas pu être chargés",
      title: (count: number) =>
        format.count(count, {
          one: "restaurant bloqué",
          other: "restaurants bloqués",
        }),
      intro:
        "Les restaurants signés qui ne sont pas en ligne 14 jours après leur signature, le plus ancien d'abord, avec ce qui leur manque.",
      emptyTitle: "Aucun restaurant bloqué",
      emptyBody:
        "Chaque restaurant signé depuis 14 jours ou plus est en ligne.",
      columns: {
        restaurant: "Restaurant",
        city: "Ville",
        signedOn: "Signé le",
        daysSinceSignature: "Depuis la signature",
        missing: "Il manque",
      },
      daysSinceSignature: (days: number) => format.count(days, nouns.day),
      items: {
        MENU: "Menu",
        BANK_DETAILS: "Coordonnées bancaires",
        PHOTOS: "Photos",
      } satisfies Record<OnboardingItem, string>,
      nothingMissing: "Rien ne manque",
    },
    cohorts: {
      loading: "Chargement des cohortes",
      loadError: "Les cohortes n'ont pas pu être chargées",
      intro:
        "Le taux d'activation à J37 de chaque cohorte mensuelle, toutes équipes confondues, et la résiliation à 6 mois des restaurants activés et non activés : la vérification du seuil d'activation.",
      emptyTitle: "Aucune cohorte",
      emptyBody: "Aucun restaurant n'est encore en ligne.",
      columns: {
        cohort: "Cohorte",
        live: "En ligne",
        activationRate: "Taux d'activation à J37",
        activatedChurn: "Résiliés à 6 mois : activés",
        notActivatedChurn: "Résiliés à 6 mois : non activés",
        gap: "Écart",
        validation: "Vérification du seuil",
      },
      provisionalHint:
        "Provisoire : un restaurant de la cohorte n'a pas atteint le jour 37, le taux peut encore changer",
      noRate: "–",
      churnRate: ({
        rate,
        churnedCount,
        count,
      }: {
        readonly rate: number;
        readonly churnedCount: number;
        readonly count: number;
      }) =>
        `${format.percent(rate)} (${format.number(churnedCount)}/${format.number(count)})`,
      gap: signedPoints,
      activationRateChange: signedPoints,
      validation: { final: "Définitive", inProgress: "En cours" },
      validationHint:
        "Définitive quand chaque activation l'est et que les 6 mois de chaque restaurant sont passés",
      chart: {
        caption:
          "Taux d'activation à J37 de chaque cohorte, mois après mois ; en pointillé, un taux provisoire. Le tableau ci-dessous donne chaque chiffre.",
        series: { final: "Taux définitif", provisional: "Taux provisoire" },
      },
    },
    dataQuality: {
      loading: "Chargement de la qualité des données",
      loadError: "La qualité des données n'a pas pu être chargée",
      intro:
        "Les enregistrements qu'aucun restaurant du back-office n'identifie avec certitude sont en quarantaine : ils ne comptent dans aucun indicateur, ni liste d'appels ni cohorte. Chaque nuit, ceux qui correspondent enfin à un restaurant en sortent.",
      total: "Enregistrements en quarantaine",
      noDataTitle: "Pas encore de données",
      noDataBody: "Le batch de nuit n'a pas encore synchronisé le cockpit.",
      columns: {
        source: "Source",
        reason: "Raison",
        records: "Enregistrements",
      },
      sources: { crm: "CRM" },
      reasons: {
        missing_back_office_id: {
          label: "ID back-office manquant",
          hint: "La signature CRM ne donne aucun ID back-office.",
        },
        unknown_back_office_id: {
          label: "ID back-office inconnu",
          hint: "La signature CRM donne un ID que le back-office n'envoie jamais, souvent une faute de frappe.",
        },
        re_signature: {
          label: "Re-signature",
          hint: "Un restaurant résilié revient sous un nouveau compte CRM : il ne reprend pas l'historique de l'ancien.",
        },
        crm_duplicate: {
          label: "Doublon CRM",
          hint: "Un second compte CRM pour un restaurant encore sous contrat : le même contrat saisi deux fois.",
        },
      },
    },
  };
};

export type Messages = ReturnType<typeof createFrench>;

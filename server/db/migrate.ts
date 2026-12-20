import type { RowDataPacket } from 'mysql2';
import { getDbPool } from './pool.js';

export interface LandingCmsData {
  announcement: {
    enabled: boolean;
    text: string;
    linkLabel: string;
    linkUrl: string;
  };
  hero: {
    badge: string;
    headlineAccent: string;
    headlineRest: string;
    subtitle: string;
    primaryCtaLabel: string;
    primaryCtaUrl: string;
    secondaryCtaLabel: string;
    secondaryCtaUrl: string;
    connectUrl: string;
    discordUrl: string;
    maxSlots: number;
  };
  ecosystemItems: Array<{ label: string; category: string }>;
  featuresSection: {
    title: string;
    subtitle: string;
    cards: Array<{
      id: string;
      title: string;
      description: string;
      tag: string;
      size: 'large' | 'standard';
    }>;
  };
  workflowSection: {
    title: string;
    subtitle: string;
    steps: Array<{
      number: string;
      title: string;
      description: string;
    }>;
  };
  donationPayment: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    qrisNote: string;
    qrisImageUrl: string;
    deliveryNote: string;
  };
  bottomCta: {
    title: string;
    subtitle: string;
    buttonLabel: string;
    buttonUrl: string;
  };
  footer: {
    tagline: string;
    discordUrl: string;
    instagramUrl: string;
    tiktokUrl: string;
    cfxUrl: string;
  };
}

export const DEFAULT_LANDING_CMS: LandingCmsData = {
  announcement: {
    enabled: true,
    text: 'Welcome to Lumora Roleplay. Citizen applications and city events are open in our official Discord.',
    linkLabel: 'Join Discord',
    linkUrl: 'https://discord.gg/lumorarp',
  },
  hero: {
    badge: 'FiveM Serious Roleplay · Living City',
    headlineAccent: 'Lumora Roleplay',
    headlineRest: 'Write your own story in a living, player-driven city.',
    subtitle:
      'Build a career, manage player-owned venues, compete in the PvP Arena and Fishing Masters, or make a name on the streets with a balanced economy and active community.',
    primaryCtaLabel: 'Connect to Server',
    primaryCtaUrl: 'https://cfx.re/',
    secondaryCtaLabel: 'Browse Vehicle Showroom',
    secondaryCtaUrl: '/donation',
    connectUrl: 'https://cfx.re/',
    discordUrl: 'https://discord.gg/lumorarp',
    maxSlots: 250,
  },
  ecosystemItems: [
    { label: 'Law Enforcement & EMS', category: 'Whitelisted' },
    { label: 'Player-Owned Venues', category: 'Business' },
    { label: 'PvP Combat Arena', category: 'Competitive' },
    { label: 'Fishing Masters & Fishdex', category: 'Lifestyle' },
    { label: 'Billiards & Nightlife', category: 'Hangouts' },
    { label: 'Custom Showroom Vehicles', category: 'Vehicles' },
    { label: 'Player-Driven Economy', category: 'Progression' },
    { label: 'Active Staff Support', category: 'Community' },
  ],
  featuresSection: {
    title: 'A living city crafted for unforgettable roleplay',
    subtitle:
      'Whether you patrol the streets, manage a restaurant, chase trophy catches by the coast, or rise with your crew, Lumora gives every citizen room to thrive.',
    cards: [
      {
        id: 'community-rp',
        title: 'Serious Storytelling & Responsive In-Game Support',
        description:
          'Character-driven roleplay backed by clear city guidelines, recurring community events, and an active staff team ready whenever you use /report in-game.',
        tag: 'Community',
        size: 'large',
      },
      {
        id: 'economy',
        title: 'Player-Owned Businesses & Balanced Economy',
        description:
          'From restaurants, lounges, and mechanic shops to emergency services and civilian trades, every career feeds into a sustainable, player-driven economy.',
        tag: 'Economy',
        size: 'standard',
      },
      {
        id: 'activities',
        title: 'PvP Arena, Fishing Masters & City Nightlife',
        description:
          'Climb the live PvP Arena standings, hunt world-record catches in Fishing Masters, or unwind with friends at custom venues and billiards tables.',
        tag: 'Activities',
        size: 'standard',
      },
      {
        id: 'immersion',
        title: 'Custom Interiors, Clothing & Smooth Performance',
        description:
          'Explore handcrafted city interiors, custom liveries, and curated assets tuned to keep your gameplay smooth even during peak city hours.',
        tag: 'Immersion',
        size: 'standard',
      },
      {
        id: 'vehicle-catalog',
        title: 'Curated Vehicle Showroom & Transparent Tracking',
        description:
          'Support server operations through our official vehicle donation catalog with clear pricing, stock availability, and verifiable order tracking.',
        tag: 'Showroom',
        size: 'standard',
      },
    ],
  },
  workflowSection: {
    title: 'Four steps to start your life in Lumora',
    subtitle:
      'New to the city? Follow this quick guide to join our Discord, complete verification, and create your character.',
    steps: [
      {
        number: '1',
        title: 'Join Lumora Discord',
        description:
          'Enter our official Discord community to read city rules, meet fellow citizens, and stay updated on city events.',
      },
      {
        number: '2',
        title: 'Complete Citizen Verification',
        description:
          'Verify your Discord account in the server so you receive your citizen access and unlock community features.',
      },
      {
        number: '3',
        title: 'Connect via FiveM',
        description:
          'Search for "Lumora Roleplay" in the Cfx.re server list or launch directly using the Connect button above.',
      },
      {
        number: '4',
        title: 'Create Your Character & Story',
        description:
          'Choose your path in the city, meet factions or businesses, and type /report anytime if you need staff assistance.',
      },
    ],
  },
  donationPayment: {
    bankName: 'Lumora Bank Transfer / QRIS',
    accountNumber: 'Contact Founder or Head Admin for the active account number',
    accountHolder: 'Lumora Roleplay Management',
    qrisNote:
      'Include your generated order code in the transfer note and upload your payment receipt for verification.',
    qrisImageUrl: '',
    deliveryNote:
      'Vehicles are delivered to your character garage via CitizenID once verified by our management team.',
  },
  bottomCta: {
    title: 'Ready to begin your chapter in Lumora Roleplay?',
    subtitle:
      'Join our official Discord community, browse the latest patch notes, or share your ideas to help shape the city.',
    buttonLabel: 'Join Official Discord',
    buttonUrl: 'https://discord.gg/lumorarp',
  },
  footer: {
    tagline: "Let's make a better roleplay community together.",
    discordUrl: 'https://discord.gg/lumorarp',
    instagramUrl: '',
    tiktokUrl: '',
    cfxUrl: 'https://cfx.re/',
  },
};

export interface PatchNotesDiscordSettings {
  channelId: string;
  mentionMode: 'none' | 'role' | 'everyone';
  mentionRoleId: string;
  mentionRoleLabel: string;
  autoPostOnPublish: boolean;
}

export const DEFAULT_PATCH_NOTES_DISCORD: PatchNotesDiscordSettings = {
  channelId: '1575100206037467186',
  mentionMode: 'role',
  mentionRoleId: '1548998360596480040',
  mentionRoleLabel: 'Warga Lumora',
  autoPostOnPublish: true,
};

export async function runMigrations(): Promise<void> {
  const db = getDbPool();

  const statements: string[] = [
    `CREATE TABLE IF NOT EXISTS \`lumora_staff_shifts\` (
      \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
      \`discord_id\` VARCHAR(64) NOT NULL,
      \`staff_name\` VARCHAR(64) NOT NULL,
      \`staff_role\` ENUM('founder', 'developer', 'head_admin', 'admin', 'helper') NOT NULL,
      \`citizenid\` VARCHAR(60) DEFAULT NULL,
      \`server_id\` INT DEFAULT NULL,
      \`clock_in_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`clock_out_at\` TIMESTAMP NULL DEFAULT NULL,
      \`duration_sec\` INT UNSIGNED DEFAULT 0,
      \`end_reason\` ENUM('active', 'manual', 'server_left') DEFAULT 'active',
      INDEX \`idx_staff_discord\` (\`discord_id\`),
      INDEX \`idx_staff_clock_in\` (\`clock_in_at\`),
      INDEX \`idx_staff_active\` (\`clock_out_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `ALTER TABLE \`lumora_staff_shifts\`
      MODIFY COLUMN \`staff_role\` ENUM('founder', 'developer', 'head_admin', 'admin', 'helper') NOT NULL`,

    `CREATE TABLE IF NOT EXISTS \`lumora_web_sessions\` (
      \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
      \`token_hash\` CHAR(64) NOT NULL UNIQUE,
      \`discord_id\` VARCHAR(64) NOT NULL,
      \`username\` VARCHAR(80) NOT NULL,
      \`global_name\` VARCHAR(80) DEFAULT NULL,
      \`avatar_url\` VARCHAR(512) DEFAULT NULL,
      \`staff_role\` ENUM('founder', 'developer', 'head_admin', 'admin', 'helper', 'donation_handler') NOT NULL,
      \`access_tier\` ENUM('superadmin', 'staff', 'donation_handler') NOT NULL,
      \`user_agent\` VARCHAR(255) DEFAULT NULL,
      \`ip_address\` VARCHAR(64) DEFAULT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`last_seen_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      \`expires_at\` TIMESTAMP NOT NULL,
      INDEX \`idx_session_discord\` (\`discord_id\`),
      INDEX \`idx_session_expires\` (\`expires_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `ALTER TABLE \`lumora_web_sessions\`
      MODIFY COLUMN \`staff_role\` ENUM('founder', 'developer', 'head_admin', 'admin', 'helper', 'donation_handler', 'member') NOT NULL,
      MODIFY COLUMN \`access_tier\` ENUM('superadmin', 'staff', 'donation_handler', 'player') NOT NULL`,

    `CREATE TABLE IF NOT EXISTS \`lumora_cms_settings\` (
      \`setting_key\` VARCHAR(64) NOT NULL PRIMARY KEY,
      \`value_json\` LONGTEXT NOT NULL,
      \`updated_by\` VARCHAR(80) DEFAULT NULL,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_donation_vehicles\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`name\` VARCHAR(120) NOT NULL,
      \`spawn_code\` VARCHAR(64) NOT NULL,
      \`category\` ENUM('class_c', 'class_b', 'class_a', 'class_s', 'limited', 'motorcycle') NOT NULL DEFAULT 'class_a',
      \`price_idr\` INT UNSIGNED NOT NULL DEFAULT 0,
      \`stock\` INT DEFAULT NULL,
      \`image_url\` VARCHAR(512) DEFAULT NULL,
      \`description\` TEXT DEFAULT NULL,
      \`specs_json\` TEXT DEFAULT NULL,
      \`is_featured\` TINYINT(1) NOT NULL DEFAULT 0,
      \`is_active\` TINYINT(1) NOT NULL DEFAULT 1,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_vehicle_cat\` (\`category\`),
      INDEX \`idx_vehicle_active\` (\`is_active\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `ALTER TABLE \`lumora_donation_vehicles\`
      MODIFY COLUMN \`category\` ENUM('super', 'sports', 'jdm', 'suv', 'sedan', 'exclusive', 'class_c', 'class_b', 'class_a', 'class_s', 'limited', 'motorcycle') NOT NULL DEFAULT 'class_a'`,

    `UPDATE \`lumora_donation_vehicles\`
      SET \`category\` = CASE \`category\`
        WHEN 'super' THEN 'class_s'
        WHEN 'sports' THEN 'class_a'
        WHEN 'jdm' THEN 'class_a'
        WHEN 'suv' THEN 'class_b'
        WHEN 'sedan' THEN 'class_c'
        WHEN 'exclusive' THEN 'limited'
        ELSE \`category\`
      END
      WHERE \`category\` IN ('super', 'sports', 'jdm', 'suv', 'sedan', 'exclusive')`,

    `ALTER TABLE \`lumora_donation_vehicles\`
      MODIFY COLUMN \`category\` ENUM('class_c', 'class_b', 'class_a', 'class_s', 'limited', 'motorcycle') NOT NULL DEFAULT 'class_a'`,

    `CREATE TABLE IF NOT EXISTS \`lumora_donation_orders\` (
      \`id\` BIGINT AUTO_INCREMENT PRIMARY KEY,
      \`order_code\` VARCHAR(32) NOT NULL UNIQUE,
      \`vehicle_id\` INT NOT NULL,
      \`vehicle_name\` VARCHAR(120) NOT NULL,
      \`spawn_code\` VARCHAR(64) NOT NULL,
      \`buyer_name\` VARCHAR(80) NOT NULL,
      \`buyer_discord\` VARCHAR(80) NOT NULL,
      \`citizenid\` VARCHAR(60) NOT NULL,
      \`amount_idr\` INT UNSIGNED NOT NULL,
      \`payment_method\` VARCHAR(64) NOT NULL DEFAULT 'Transfer Manual',
      \`proof_url\` VARCHAR(512) DEFAULT NULL,
      \`buyer_note\` TEXT DEFAULT NULL,
      \`status\` ENUM('pending', 'verified', 'delivered', 'rejected') NOT NULL DEFAULT 'pending',
      \`admin_note\` TEXT DEFAULT NULL,
      \`reviewed_by\` VARCHAR(80) DEFAULT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_order_status\` (\`status\`),
      INDEX \`idx_order_created\` (\`created_at\`),
      FOREIGN KEY (\`vehicle_id\`) REFERENCES \`lumora_donation_vehicles\`(\`id\`) ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_kpi_config\` (
      \`id\` TINYINT NOT NULL PRIMARY KEY DEFAULT 1,
      \`target_weekly_hours\` DECIMAL(6,2) NOT NULL DEFAULT 14.00,
      \`target_weekly_reports\` INT UNSIGNED NOT NULL DEFAULT 15,
      \`weight_hours\` TINYINT UNSIGNED NOT NULL DEFAULT 50,
      \`weight_reports\` TINYINT UNSIGNED NOT NULL DEFAULT 35,
      \`weight_consistency\` TINYINT UNSIGNED NOT NULL DEFAULT 15,
      \`tier_a_min_score\` TINYINT UNSIGNED NOT NULL DEFAULT 85,
      \`tier_b_min_score\` TINYINT UNSIGNED NOT NULL DEFAULT 65,
      \`base_payroll_idr\` INT UNSIGNED NOT NULL DEFAULT 0,
      \`updated_by\` VARCHAR(80) DEFAULT NULL,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_patch_notes\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`version\` VARCHAR(32) NOT NULL,
      \`title\` VARCHAR(160) NOT NULL,
      \`slug\` VARCHAR(180) NOT NULL UNIQUE,
      \`summary\` TEXT DEFAULT NULL,
      \`category\` ENUM('major', 'feature', 'fix', 'balance', 'maintenance') NOT NULL DEFAULT 'feature',
      \`banner_url\` VARCHAR(512) DEFAULT NULL,
      \`sections_json\` LONGTEXT NOT NULL,
      \`status\` ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
      \`author_name\` VARCHAR(80) NOT NULL,
      \`author_avatar\` VARCHAR(512) DEFAULT NULL,
      \`discord_channel_id\` VARCHAR(64) DEFAULT NULL,
      \`discord_message_id\` VARCHAR(64) DEFAULT NULL,
      \`discord_synced_at\` TIMESTAMP NULL DEFAULT NULL,
      \`published_at\` TIMESTAMP NULL DEFAULT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_patch_status_pub\` (\`status\`, \`published_at\`),
      INDEX \`idx_patch_category\` (\`category\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_dev_requests\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`request_type\` ENUM('feature', 'bug_fix') NOT NULL DEFAULT 'feature',
      \`title\` VARCHAR(160) NOT NULL,
      \`area\` VARCHAR(64) NOT NULL DEFAULT 'General',
      \`priority\` ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
      \`description\` TEXT NOT NULL,
      \`reason\` TEXT NOT NULL,
      \`preview_url\` VARCHAR(512) DEFAULT NULL,
      \`attachment_url\` VARCHAR(512) DEFAULT NULL,
      \`status\` ENUM('pending', 'approved', 'declined') NOT NULL DEFAULT 'pending',
      \`decision_note\` TEXT DEFAULT NULL,
      \`requester_discord_id\` VARCHAR(64) NOT NULL,
      \`requester_name\` VARCHAR(80) NOT NULL,
      \`requester_role\` VARCHAR(32) NOT NULL,
      \`reviewed_by\` VARCHAR(80) DEFAULT NULL,
      \`reviewed_at\` TIMESTAMP NULL DEFAULT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_devreq_status\` (\`status\`, \`created_at\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_dev_tasks\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`request_id\` INT DEFAULT NULL,
      \`title\` VARCHAR(160) NOT NULL,
      \`task_type\` ENUM('feature', 'bug_fix', 'improvement', 'infra') NOT NULL DEFAULT 'feature',
      \`area\` VARCHAR(64) NOT NULL DEFAULT 'General',
      \`status\` ENUM('backlog', 'todo', 'in_progress', 'testing', 'done') NOT NULL DEFAULT 'todo',
      \`priority\` ENUM('low', 'medium', 'high', 'urgent') NOT NULL DEFAULT 'medium',
      \`target_version\` VARCHAR(32) DEFAULT NULL,
      \`assignee_name\` VARCHAR(80) DEFAULT NULL,
      \`due_date\` DATE DEFAULT NULL,
      \`notes\` LONGTEXT DEFAULT NULL,
      \`reason\` TEXT DEFAULT NULL,
      \`checklist_json\` LONGTEXT NOT NULL,
      \`preview_url\` VARCHAR(512) DEFAULT NULL,
      \`attachment_url\` VARCHAR(512) DEFAULT NULL,
      \`created_by\` VARCHAR(80) NOT NULL,
      \`updated_by\` VARCHAR(80) DEFAULT NULL,
      \`position\` INT NOT NULL DEFAULT 0,
      \`completed_at\` TIMESTAMP NULL DEFAULT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_devtask_status\` (\`status\`, \`position\`),
      INDEX \`idx_devtask_req\` (\`request_id\`),
      FOREIGN KEY (\`request_id\`) REFERENCES \`lumora_dev_requests\`(\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_player_ideas\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`title\` VARCHAR(160) NOT NULL,
      \`category\` ENUM('economy', 'jobs', 'vehicles', 'police_ems', 'gangs_pvp', 'ui_qol', 'other') NOT NULL DEFAULT 'other',
      \`description\` TEXT NOT NULL,
      \`reason\` TEXT NOT NULL,
      \`preview_url\` VARCHAR(512) DEFAULT NULL,
      \`status\` ENUM('open', 'planned', 'in_progress', 'shipped', 'declined') NOT NULL DEFAULT 'open',
      \`staff_response\` TEXT DEFAULT NULL,
      \`linked_task_id\` INT DEFAULT NULL,
      \`author_discord_id\` VARCHAR(64) NOT NULL,
      \`author_name\` VARCHAR(80) NOT NULL,
      \`author_avatar\` VARCHAR(512) DEFAULT NULL,
      \`author_role\` VARCHAR(32) NOT NULL DEFAULT 'member',
      \`reviewed_by\` VARCHAR(80) DEFAULT NULL,
      \`reviewed_at\` TIMESTAMP NULL DEFAULT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX \`idx_idea_status_created\` (\`status\`, \`created_at\`),
      INDEX \`idx_idea_task\` (\`linked_task_id\`),
      FOREIGN KEY (\`linked_task_id\`) REFERENCES \`lumora_dev_tasks\`(\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS \`lumora_player_idea_votes\` (
      \`idea_id\` INT NOT NULL,
      \`discord_id\` VARCHAR(64) NOT NULL,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (\`idea_id\`, \`discord_id\`),
      INDEX \`idx_idea_vote_user\` (\`discord_id\`),
      FOREIGN KEY (\`idea_id\`) REFERENCES \`lumora_player_ideas\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  ];

  for (const sql of statements) {
    await db.query(sql);
  }

  // Seed default CMS landing settings if absent
  const [cmsRows] = await db.query<RowDataPacket[]>(
    'SELECT setting_key FROM lumora_cms_settings WHERE setting_key = ?',
    ['landing']
  );
  if (cmsRows.length === 0) {
    await db.query(
      'INSERT INTO lumora_cms_settings (setting_key, value_json, updated_by) VALUES (?, ?, ?)',
      ['landing', JSON.stringify(DEFAULT_LANDING_CMS), 'system']
    );
  }

  // Seed default patch notes Discord settings if absent
  const [patchDiscordRows] = await db.query<RowDataPacket[]>(
    'SELECT setting_key FROM lumora_cms_settings WHERE setting_key = ?',
    ['patch_notes_discord']
  );
  if (patchDiscordRows.length === 0) {
    await db.query(
      'INSERT INTO lumora_cms_settings (setting_key, value_json, updated_by) VALUES (?, ?, ?)',
      ['patch_notes_discord', JSON.stringify(DEFAULT_PATCH_NOTES_DISCORD), 'system']
    );
  }

  // Seed default KPI config row if absent
  await db.query('INSERT IGNORE INTO lumora_kpi_config (id) VALUES (1)');
}

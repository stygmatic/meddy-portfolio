// Gallery registry.
//
// To add media: drop files into public/gallery/<slug>/ and rebuild. Files are
// picked up automatically (sorted by name), so there is nothing to register.
//
// Notes:
// - HEIC/HEIF files are skipped because browsers cannot display them. Export a
//   JPG or PNG copy and that copy will show up instead.
// - Hidden files (starting with ".") are ignored.
// - Display names come from the filename without its extension. Rename a file
//   to change its label.

import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

export type FileType = 'image' | 'video' | 'text' | 'stl' | 'pdf' | 'docx' | 'other';

export interface ProjectFile {
  name: string; // display name
  file: string; // filename inside public/gallery/<slug>/
  type: FileType;
}

export interface GalleryProject {
  slug: string;
  title: string;
  description: string;
  cover?: string; // filename used as the index card image; defaults to the first image
  listed?: boolean; // show on the /gallery index (default true)
  files: ProjectFile[];
}

interface ProjectConfig {
  slug: string;
  title: string;
  description: string;
  cover?: string;
  listed?: boolean;
}

const projectConfigs: ProjectConfig[] = [
  {
    slug: 'caelus',
    title: 'Caelus Industries',
    description: 'Autonomous defense platforms: hybrid drone ISR system and Mukagen counter-UAS weapon station with multi-sensor fusion on NVIDIA Jetson.',
    cover: 'Yemoja_preview.JPEG',
  },
  {
    slug: 'horizon-avionics',
    title: 'Horizon Avionics',
    description: 'Flight computers for rockets and drones. Led a team of 10+ engineers through 500+ hours of R&D and secured 4 corporate partnerships.',
    cover: 'PNG image 2.png',
  },
  {
    slug: 'space-pickles',
    title: 'Space Pickles Rocketry',
    description: 'Nonprofit raising $20K+ to fund rockets and teach STEM to underserved communities. NASA/DoD AstroCamps partner. 500+ students taught.',
    cover: 'Still_2026-02-09_013022_1.1.8-2.JPG',
  },
  {
    slug: 'bahar-systems',
    title: 'Bahar Systems',
    description: 'Makers of Gannet, a hybrid air-water drone that flies, lands on the water, and submerges for surveillance and inspection.',
  },
  {
    slug: 'payallio',
    title: 'Payallio',
    description: 'QR code platform enabling cashless donations for homeless individuals. Provisional patent filed. Presented to Oakland City Hall.',
    listed: false,
  },
  {
    slug: 'uav-drone',
    title: 'UAV Drone Design',
    description: 'CFD-optimized fixed-wing UAV. Ran fluid dynamics simulations to maximize lift-to-drag ratio and minimize energy consumption.',
    listed: false,
  },
  {
    slug: 'go-kart',
    title: 'Hybrid Go-Kart',
    description: 'Independently designed and built a hybrid go-kart with a novel dual-powertrain combining system that merges two independent RPM sources to a single axle.',
    listed: false,
  },
];

const TYPE_BY_EXT: Record<string, FileType> = {
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', avif: 'image',
  mp4: 'video', mov: 'video', m4v: 'video', webm: 'video',
  stl: 'stl',
  pdf: 'pdf',
  docx: 'docx',
  txt: 'text', md: 'text',
};

const SKIP_EXT = new Set(['heic', 'heif']);

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function discoverFiles(slug: string): ProjectFile[] {
  // Astro builds and dev run from the project root.
  const dir = join(process.cwd(), 'public', 'gallery', slug);
  if (!existsSync(dir)) return [];

  return readdirSync(dir)
    .filter(name => !name.startsWith('.'))
    .sort((a, b) => collator.compare(a, b))
    .flatMap((file): ProjectFile[] => {
      const ext = file.split('.').pop()?.toLowerCase() ?? '';
      if (SKIP_EXT.has(ext)) return [];
      return [{
        name: file.replace(/\.[^.]+$/, ''),
        file,
        type: TYPE_BY_EXT[ext] ?? 'other',
      }];
    });
}

/** Web-sized preview made by scripts/thumbs.mjs. */
export const thumb = (slug: string, file: string) => `/thumbs/${slug}/${encodeURIComponent(file)}.webp`;

export const projects: GalleryProject[] = projectConfigs.map(config => {
  const files = discoverFiles(config.slug);
  return {
    ...config,
    cover: config.cover ?? files.find(f => f.type === 'image')?.file,
    listed: config.listed ?? true,
    files,
  };
});

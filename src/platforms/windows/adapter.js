import { validateCommonProject } from '../adapter-contract.js';
import { toBytes } from '../../utils/bytes.js';
import { slugify } from '../../utils/path-safety.js';

export function generateWindowsElectronConfig(project, config = {}) {
  return {
    appId: project.appId || 'com.example.app',
    productName: project.name || 'My App',
    directories: { output: 'dist/windows' },
    files: ['www/**/*', 'electron/**/*', 'package.json'],
    win: {
      target: [
        { target: 'nsis', arch: ['x64', 'arm64'] },
        { target: 'msi', arch: ['x64'] },
        { target: 'portable', arch: ['x64'] },
        { target: 'appx', arch: ['x64'] },
      ],
      icon: 'build/windows/icon.ico',
      signAndEditExecutable: true,
    },
    nsis: {
      oneClick: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      uninstallDisplayName: project.name || 'My App',
    },
    appx: {
      identityName: project.appId || 'com.example.app',
      displayName: project.name || 'My App',
    },
    publish: config.autoUpdate ? [{ provider: 'generic', url: '${UPDATE_SERVER_URL}' }] : null,
  };
}

export const windowsAdapter = {
  id: 'windows',
  name: 'Windows (EXE / MSI / MSIX)',
  category: 'desktop',
  formats: ['Portable EXE', 'EXE Installer (NSIS)', 'MSI', 'MSIX', 'ZIP Bundle'],
  requiresExternalTools: false,
  externalRequirements: ['Electron Builder / NSIS / WiX / MakeAppx & Authenticode cert for native signed installers'],

  checkEnvironment(env = {}) {
    const missing = [];
    if (!env.nsis) missing.push('NSIS (makensis)');
    if (!env.wix) missing.push('WiX Toolset');
    if (!env.makeappx) missing.push('Windows SDK (makeappx)');
    if (!env.signtool) missing.push('SignTool');
    return {
      ready: true,
      mode: missing.length === 0 ? 'native' : 'builtin',
      missing,
      notes: 'Built-in EXE stub packer & MSIX packager are ready in-browser. Native NSIS/MSI/signed MSIX require external Windows packaging tools.',
    };
  },

  validate({ project }) {
    return validateCommonProject({ project });
  },

  async build({ project, config, mode, log, setProgress }) {
    if (mode === 'config') {
      setProgress(60, 'Generating Electron Builder Windows configuration...');
      const cfg = generateWindowsElectronConfig(project, config);
      const data = toBytes(JSON.stringify(cfg, null, 2));
      log('Generated electron-builder.windows.json (NSIS/MSI/Portable/MSIX, x64 + ARM64).');
      return {
        artifacts: [{ name: `${slugify(project.name)}-electron-builder.windows.json`, mime: 'application/json', data }],
      };
    }
    if (typeof globalThis.document !== 'undefined') {
      const btnId = mode === 'msix' ? 'msixBtn' : mode === 'zip' ? 'exeZipBtn' : 'exeBtn';
      const btn = globalThis.document.getElementById(btnId);
      if (btn && !btn.disabled) {
        log(`Delegating ${btnId} to built-in Windows PE/MSIX packager.`);
        btn.click();
        return {
          status: 'delegated',
          message: `Triggered built-in Windows packager (${btnId}). Check the Build Log for output.`,
          artifacts: [],
        };
      }
    }
    return {
      status: 'unavailable',
      message: 'Native Windows installer build requires Electron Builder/NSIS/WiX/MakeAppx. Use browser UI built-in packager or export mode="config".',
      artifacts: [],
    };
  },
};

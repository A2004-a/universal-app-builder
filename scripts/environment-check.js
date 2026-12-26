#!/usr/bin/env node
/**
 * Environment & toolchain detector.
 * Classifies dependencies honestly as READY | MISSING | OUTDATED | MISCONFIGURED | UNSUPPORTED
 * and attaches installation instructions, version requirements, and validation commands.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

function probe(cmd, args = ['--version']) {
  try {
    const out = execFileSync(cmd, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    });
    return { available: true, version: (out || '').trim().split(/\r?\n/)[0].slice(0, 120) };
  } catch (err) {
    const stderr = String(err?.stderr || '').trim().split(/\r?\n/)[0];
    if (err?.status === 0 && stderr) return { available: true, version: stderr.slice(0, 120) };
    return { available: false, version: null };
  }
}

function firstOf(names, args) {
  for (const n of names) { const r = probe(n, args); if (r.available) return r; }
  return { available: false, version: null };
}

/** For tools without a version flag (codesign answers every unknown option with an error). */
function probePath(file) {
  const found = fs.existsSync(file);
  return { available: found, version: found ? file : null };
}

function probeWhere(name, platform) {
  if (platform !== 'win32') return probe(name, ['--version']);
  try {
    const located = execFileSync('where.exe', [name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5000,
    }).trim().split(/\r?\n/)[0];
    return { available: Boolean(located), version: located ? `found (${located})` : null };
  } catch {
    return { available: false, version: null };
  }
}

function withGuide(raw, { required = false, unsupportedReason = null, minVersion = null, install = '', envVar = null, validate = '' } = {}) {
  let status = 'READY';
  if (unsupportedReason) status = 'UNSUPPORTED';
  else if (!raw.available) status = 'MISSING';
  else if (minVersion && raw.version) {
    const m = raw.version.match(/(\d+)\.(\d+)/);
    const req = minVersion.match(/(\d+)\.(\d+)/);
    if (m && req && (Number(m[1]) < Number(req[1]) || (Number(m[1]) === Number(req[1]) && Number(m[2]) < Number(req[2])))) {
      status = 'OUTDATED';
    }
  }
  return { ...raw, status, required, minVersion, install, envVar, validate, reason: unsupportedReason };
}

export function detectEnvironment() {
  const platform = os.platform();
  const arch = os.arch();
  const isMac = platform === 'darwin';
  const isLinux = platform === 'linux';

  const androidHomeSet = Boolean(process.env.ANDROID_HOME);
  const androidHomeValid = Boolean(process.env.ANDROID_HOME && fs.existsSync(process.env.ANDROID_HOME));
  const androidSdkRootSet = Boolean(process.env.ANDROID_SDK_ROOT);
  const androidSdkRootValid = Boolean(process.env.ANDROID_SDK_ROOT && fs.existsSync(process.env.ANDROID_SDK_ROOT));
  const javaHomeValid = Boolean(process.env.JAVA_HOME && fs.existsSync(process.env.JAVA_HOME));
  const sdkRoot = androidHomeValid ? process.env.ANDROID_HOME : androidSdkRootValid ? process.env.ANDROID_SDK_ROOT : null;
  const hasNdk = Boolean(sdkRoot && fs.existsSync(`${sdkRoot}/ndk`));
  const hasBuildTools = Boolean(sdkRoot && fs.existsSync(`${sdkRoot}/build-tools`));

  const tools = {
    node: withGuide({ available: true, version: process.version }, { required: true, minVersion: '20.0', install: 'https://nodejs.org/', validate: 'node --version' }),
    npm: withGuide(probeWhere('npm', platform), { install: 'Bundled with Node.js', validate: 'npm --version' }),
    pnpm: withGuide(probeWhere('pnpm', platform), { install: 'npm install -g pnpm', validate: 'pnpm --version' }),
    yarn: withGuide(probeWhere('yarn', platform), { install: 'npm install -g yarn', validate: 'yarn --version' }),
    git: withGuide(probe('git', ['--version']), { install: 'https://git-scm.com/downloads', validate: 'git --version' }),
    python: withGuide(firstOf(['python3', 'python'], ['--version']), { install: 'https://www.python.org/downloads/', validate: 'python --version' }),
    java: withGuide(probe('java', ['-version']), { minVersion: '17.0', install: 'Install JDK 17 or 21 (Eclipse Temurin)', envVar: 'JAVA_HOME', validate: 'java -version' }),
    javac: withGuide(probe('javac', ['-version']), { minVersion: '17.0', install: 'Install JDK 17 or 21', envVar: 'JAVA_HOME', validate: 'javac -version' }),
    keytool: withGuide(probe('keytool', ['-help']), { install: 'Bundled with JDK', validate: 'keytool -help' }),
    adb: withGuide(probe('adb', ['version']), { install: 'Android Platform Tools', envVar: 'ANDROID_HOME', validate: 'adb version' }),
    gradle: withGuide(probe('gradle', ['--version']), { install: 'https://gradle.org/install/', validate: 'gradle --version' }),
    sdkmanager: withGuide(probe('sdkmanager', ['--version']), { install: 'Android Command-line Tools', envVar: 'ANDROID_HOME', validate: 'sdkmanager --list' }),
    androidBuildTools: withGuide({ available: hasBuildTools, version: hasBuildTools ? 'present in SDK' : null }, { install: 'sdkmanager "build-tools;35.0.0"', envVar: 'ANDROID_HOME', validate: 'ls $ANDROID_HOME/build-tools' }),
    androidNdk: withGuide({ available: hasNdk, version: hasNdk ? 'present in SDK' : null }, { install: 'sdkmanager "ndk;26.1.10909125"', envVar: 'ANDROID_HOME', validate: 'ls $ANDROID_HOME/ndk' }),
    electronBuilder: withGuide(probeWhere('electron-builder', platform), { install: 'npm install -D electron-builder', validate: 'npx electron-builder --version' }),
    makensis: withGuide(probe('makensis', ['-VERSION']), { install: 'Install NSIS (Windows installer builder)', validate: 'makensis -VERSION' }),
    wix: withGuide(probe('wix', ['--version']), { install: 'dotnet tool install -g wix', validate: 'wix --version' }),
    makeappx: withGuide(probe('makeappx', ['/?']), { install: 'Install Windows 11 SDK', validate: 'makeappx /?' }),
    signtool: withGuide(probe('signtool', ['/?']), { install: 'Install Windows 11 SDK', validate: 'signtool /?' }),
    vsBuildTools: withGuide(probe('cl', []), { unsupportedReason: platform !== 'win32' ? 'Windows only' : null, install: 'Install Visual Studio Build Tools (C++ workload)', validate: 'cl' }),
    xcodebuild: withGuide(isMac ? probe('xcodebuild', ['-version']) : { available: false, version: null }, { unsupportedReason: isMac ? null : 'Requires macOS', install: 'Install Xcode from Mac App Store', validate: 'xcodebuild -version' }),
    codesign: withGuide(isMac ? probePath('/usr/bin/codesign') : { available: false, version: null }, { unsupportedReason: isMac ? null : 'Requires macOS', install: 'xcode-select --install', validate: 'codesign --help' }),
    dotnet: withGuide(probe('dotnet', ['--version']), { install: 'https://dot.net/download', validate: 'dotnet --version' }),
    cargo: withGuide(probe('cargo', ['--version']), { install: 'https://rustup.rs/', validate: 'cargo --version' }),
  };

  const envVars = {
    ANDROID_HOME: { set: androidHomeSet, valid: androidHomeValid, status: androidHomeValid ? 'READY' : androidHomeSet ? 'MISCONFIGURED' : 'MISSING' },
    ANDROID_SDK_ROOT: { set: androidSdkRootSet, valid: androidSdkRootValid, status: androidSdkRootValid ? 'READY' : androidSdkRootSet ? 'MISCONFIGURED' : 'MISSING' },
    JAVA_HOME: { set: Boolean(process.env.JAVA_HOME), valid: javaHomeValid, status: javaHomeValid ? 'READY' : process.env.JAVA_HOME ? 'MISCONFIGURED' : 'MISSING' },
  };

  const platforms = {
    web: { builtinReady: true, nativeReady: true, status: 'READY' },
    android: {
      builtinReady: true,
      nativeReady: Boolean(sdkRoot && tools.gradle.available),
      status: sdkRoot && tools.gradle.available ? 'READY' : 'BUILTIN_ONLY',
    },
    windows: {
      builtinReady: true,
      nativeReady: Boolean(tools.electronBuilder.available || tools.makensis.available || tools.wix.available),
      status: tools.makensis.available || tools.wix.available ? 'READY' : 'BUILTIN_ONLY',
    },
    macos: {
      builtinReady: true,
      nativeReady: isMac && tools.codesign.available,
      status: isMac ? 'READY' : 'UNSUPPORTED_SIGNING_HOST',
    },
    linux: {
      builtinReady: true,
      nativeReady: isLinux,
      status: isLinux ? 'READY' : 'BUILTIN_ONLY',
    },
    ios: {
      builtinReady: true,
      nativeReady: isMac && tools.xcodebuild.available,
      status: isMac && tools.xcodebuild.available ? 'READY' : 'PROJECT_GEN_ONLY',
    },
  };

  return { host: { platform, arch }, tools, envVars, platforms, checkedAt: new Date().toISOString() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = detectEnvironment();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('=== Universal App Builder — Environment Check ===');
    console.log(`Host: ${report.host.platform} (${report.host.arch})`);
    console.log('\nToolchains:');
    for (const [k, v] of Object.entries(report.tools)) {
      const detail = v.available ? (v.version || 'installed') : (v.reason || v.install || 'not found');
      console.log(`  ${v.status.padEnd(13)} ${k.padEnd(18)} ${detail}`);
    }
    console.log('\nEnvironment Variables:');
    for (const [k, info] of Object.entries(report.envVars)) {
      console.log(`  ${info.status.padEnd(13)} ${k}`);
    }
    console.log('\nPlatform Build Readiness:');
    for (const [p, info] of Object.entries(report.platforms)) {
      console.log(`  ${p.padEnd(10)} ${info.status}`);
    }
  }
}

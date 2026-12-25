import type { TunnelOption, InstallerOption } from '~/types';
import { t } from '~/utils/i18n';

// The labels are getters: they follow the language.

export const INSTALLER_OPTIONS: InstallerOption[] = [
	{
		id: 'remote',
		get label() {
			return t('Enable remote script and command');
		},
		flag: 'x',
		platformSupport: 'all',
	},
	{
		id: 'sudoright',
		get label() {
			return t('Give remote scripts and command sudo rights');
		},
		flag: 's',
		platformSupport: 'linux',
	},
	{
		id: 'filetransfer',
		get label() {
			return t('Enable file transfer');
		},
		flag: 'r',
		platformSupport: 'all',
	},
	{
		id: 'sudotransfer',
		get label() {
			return t('Enable file transfer sudo rights');
		},
		flag: 'b',
		platformSupport: 'linux',
	},
	{
		id: 'tacoscript',
		get label() {
			return t('Install Tacoscript along with the Procy client');
		},
		flag: 'i',
		platformSupport: 'all',
	},
] as const;

export const TUNNEL_OPTIONS: TunnelOption[] = [
	{
		id: 'ssh',
		label: 'SSH',
		ports: '22',
	},
	{
		id: 'rdp',
		get label() {
			return t('Remote Desktop (RDP)');
		},
		ports: '3389',
	},
	{
		id: 'vnc',
		label: 'VNC',
		ports: '5900',
	},
	{
		id: 'realvnc',
		label: 'RealVNC®',
		ports: '5900',
	},
	{
		id: 'http',
		label: 'HTTP',
		ports: '80',
	},
	{
		id: 'https',
		label: 'HTTPs',
		ports: '443',
	},
	{
		id: 'other',
		get label() {
			return t('Any Service');
		},
		ports: '80',
	},
	{
		id: 'forwarding',
		get label() {
			return t('Service Forwarding');
		},
		ports: '',
	},
] as const;

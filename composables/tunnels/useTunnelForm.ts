import { storeToRefs } from 'pinia';
import type { Client, TunnelFormState, TunnelPayload } from '~/types';
import { useTunnelValidation } from '~/composables/tunnels/useTunnelValidation';
import { TUNNEL_OPTIONS } from '~/constants';
import { mainSessionKind } from '~/utils/connectSession';
import { DEFAULT_PORT } from '~/utils/credentials';
import { portsErrorMessage } from '~/utils/publicPorts';
import { aclForModel, requestAcl } from '~/utils/tunnelAcl';
import { usePublicPorts } from '~/composables/usePublicPorts';

export function useTunnelForm(client: Pick<Client, 'id' | 'os' | 'os_kernel'>) {
	const tunnelStore = useTunnelStore();
	const profileStore = useProfile();
	const { ip: serverIp } = storeToRefs(profileStore);
	const errors = ref({});
	const { mode: portsMode } = usePublicPorts();

	const kind = mainSessionKind(client) ?? 'ssh';
	const formState = reactive<TunnelFormState>({
		service: kind,
		forwardingService: kind,
		forwardDestination: '',
		port: DEFAULT_PORT[kind],
		storeInLibrary: false,
		protocol: 'tcp',
		name: '',
		lport_random: 'random',
		lport: 20000,
		acl_model: 'current',
		acl_risk: false,
		acl: '',
		http_proxy: false,
		auth_user: '',
		auth_password: '',
		host_header: '',
		skip_idle_timeout: true,
		idle_timeout_minutes: 5,
		autoclose_enable: false,
		autoclose_hour: 2,
		autoclose_minute: 30,
	});

	const isLoading = ref(false);
	/** Why the form was not sent, or ''. */
	const problem = ref('');

	const { lportError, lportErrorMessage, forwardingError, isFormValid } = useTunnelValidation(formState);

	const handleServiceChange = (newService: string) => {
		const config = TUNNEL_OPTIONS.find(config => config.id === newService);
		if (config?.ports) {
			formState.port = parseInt(config.ports);
		}
	};

	const handleAclModelChange = (model: TunnelFormState['acl_model']) => {
		problem.value = '';
		formState.acl = aclForModel(model, serverIp.value);
	};

	const loadIp = async () => {
		const before = formState.acl;
		await profileStore.loadServerIp();
		// The user may have typed an address in the meantime.
		if (formState.acl === before && !before) formState.acl = aclForModel(formState.acl_model, serverIp.value);
	};

	/** Whether the tunnel was created. */
	const handleSubmit = async (e: Event): Promise<boolean> => {
		e.preventDefault();
		problem.value = '';
		if (isLoading.value || !isFormValid.value) return false;
		if (formState.acl_model === 'current' && !serverIp.value) {
			isLoading.value = true;
			await loadIp().finally(() => isLoading.value = false);
		}
		const access = requestAcl(formState, serverIp.value, portsMode.value);
		if ('problem' in access) {
			problem.value = access.problem;
			return false;
		}
		const payload: TunnelPayload = {
			remote: String(formState.port),
			scheme: formState.service,
			acl: access.acl,
			protocol: formState.protocol,
		};

		if (formState.service === 'forwarding' && formState.forwardingService) {
			payload.scheme = formState.forwardingService;
			payload.remote = `${formState.forwardDestination}:${formState.port}`;
		}
		if (formState.skip_idle_timeout) {
			payload['idle-timeout-minutes'] = formState.idle_timeout_minutes;
		}
		else {
			payload['skip-idle-timeout'] = 1;
		}

		if (formState.autoclose_enable) {
			payload['auto-close'] = `${formState.autoclose_hour}h${formState.autoclose_minute}m`;
		}
		if (formState.http_proxy) {
			payload.http_proxy = formState.http_proxy;
		}
		try {
			isLoading.value = true;
			const { data, error } = await tunnelStore.createTunnel(client.id, payload);
			if (error) {
				errors.value = error;
				// The public ports setting's refusals say what to do.
				problem.value = portsErrorMessage({ data: error }) ?? '';
			}
			else {
				if (formState.storeInLibrary && formState.name) {
					const { $api } = useNuxtApp();
					await $api.clients.createStoredTunnel(client.id, {
						name: formState.name,
						scheme: payload.scheme,
						remote_ip: data?.data?.rhost || 'localhost',
						remote_port: Number(data?.data?.rport ?? formState.port),
						public_port: data?.data?.lport ? Number(data.data.lport) : undefined,
						acl: payload.acl,
					});
				}
				return true;
			}
		}
		catch (e) {
			console.error(e);
		}
		finally {
			isLoading.value = false;
		}
		return false;
	};

	watch(() => formState.service, handleServiceChange);
	watch(() => formState.acl_model, handleAclModelChange);

	onMounted(loadIp);
	return {
		formState,
		isLoading,
		problem,
		lportError,
		lportErrorMessage,
		forwardingError,
		isFormValid,
		handleSubmit,
	};
}

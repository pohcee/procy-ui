<template>
	<!-- The sign-in identities linked to a login, one per provider (GET …/oidc-identities). -->
	<p
		v-if="identities.length === 0"
		class="text-sm text-app-text-3"
	>
		{{ empty }}
	</p>
	<ul
		v-else
		class="flex flex-col divide-y divide-app-border-subtle rounded-[10px] border border-app-border"
	>
		<li
			v-for="(identity, i) in identities"
			:key="`${identity.provider}-${i}`"
			class="flex items-center gap-3 px-3 py-2.5"
		>
			<ProviderLogo :type="typeOf(identity.provider)" />
			<div class="min-w-0 flex-1">
				<p class="flex flex-wrap items-center gap-1.5 text-sm font-medium text-app-text">
					{{ identity.providerLabel }}
					<span
						v-if="current && identity.provider === current"
						class="st-chip"
					>{{ t('This session') }}</span>
				</p>
				<p class="break-words text-[13px] text-app-text-3">
					<span v-if="identity.email">{{ identity.email }} · </span>{{ t('linked {when}', { when: ago(identity.linkedAt) }) }}<template v-if="identity.lastLoginAt">
						· {{ t('last sign-in {when}', { when: ago(identity.lastLoginAt) }) }}
					</template>
				</p>
			</div>
			<span
				v-if="canUnlink && !identity.provider"
				class="text-xs text-app-text-4"
				:title="t('This provider is no longer configured on the server.')"
			>{{ t('no longer offered') }}</span>
			<AppButton
				v-else-if="canUnlink"
				variant="secondary"
				:disabled="busy === identity.provider"
				@click="emit('unlink', identity)"
			>
				{{ t('Unlink') }}
			</AppButton>
		</li>
	</ul>
</template>

<script setup lang="ts">
import ProviderLogo from '~/components/ProviderLogo.vue';
import { ago } from '~/utils/ago';
import { t } from '~/utils/i18n';
import type { OidcIdentity, OidcProviderType } from '~/utils/oidc';

const props = withDefaults(defineProps<{
	identities: OidcIdentity[];
	/** Administrators unlink an identity; its next sign-in with that provider links one again. */
	canUnlink?: boolean;
	/** The provider id being unlinked. */
	busy?: string;
	emptyText?: string;
	/** The provider id the viewer's own session signed in with: its row says so. */
	current?: string;
}>(), { canUnlink: false, busy: '', current: '' });
const empty = computed(() => props.emptyText ?? t('No sign-in account is linked yet.'));

const emit = defineEmits<{ (e: 'unlink', identity: OidcIdentity): void }>();

const { providers } = useSignInProviders();
const typeOf = (id: string): OidcProviderType => providers.value.find(p => p.id === id)?.type ?? 'generic';
</script>

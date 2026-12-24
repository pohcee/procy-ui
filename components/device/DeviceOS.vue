<template>
	<AppCard :title="t('Operating system')">
		<DeviceKv
			:items="[
				{ label: t('OS full name'), value: device?.os_full_name },
				{ label: t('OS family'), value: device?.os_family },
				{ label: t('OS version'), value: device?.os_version, mono: true },
				{ label: t('Virtualization system'), value: device?.os_virtualization_system },
				{ label: t('Virtualization role'), value: device?.os_virtualization_role },
				{ label: t('Timezone'), value: device?.timezone },
			]"
		/>
	</AppCard>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';
import DeviceKv from '~/components/device/DeviceKv.vue';
import type { Client } from '~/types';

defineProps<{
	device: Client;
}>();
</script>

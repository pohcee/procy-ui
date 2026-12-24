<template>
	<!--
		Shared shell for every Settings page: "Settings" page header, the settings
		sub-navigation (vertical on md+, scrolling tabs on phones) and the content column.
		Usage:
			<SettingsLayout heading="Users" description="…">
				<template #actions><AppButton>Add user</AppButton></template>
				…content…
			</SettingsLayout>
	-->
	<NewPageWrapper>
		<AppPage
			:title="t('Settings')"
			:description="t('Your profile and preferences, plus server-wide administration.')"
		>
			<div class="flex flex-col gap-5 md:flex-row md:items-start md:gap-6">
				<NewSettingsSidebar />
				<div class="flex min-w-0 flex-1 flex-col gap-4">
					<div
						v-if="heading || $slots.actions"
						class="flex flex-wrap items-center justify-between gap-3"
					>
						<div class="min-w-0">
							<h2 class="text-lg font-semibold text-app-text">
								{{ heading }}
							</h2>
							<p
								v-if="description"
								class="mt-0.5 text-[13px] text-app-text-3"
							>
								{{ description }}
							</p>
						</div>
						<div
							v-if="$slots.actions"
							class="flex flex-wrap items-center gap-2"
						>
							<slot name="actions" />
						</div>
					</div>
					<slot />
				</div>
			</div>
		</AppPage>
	</NewPageWrapper>
</template>

<script setup lang="ts">
import { t } from '~/utils/i18n';

defineProps<{
	heading?: string;
	description?: string;
}>();
</script>

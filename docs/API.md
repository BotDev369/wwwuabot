# Ендпоїнти API

> **Згенеровано** — не правити руками: `npm run doc:api` (`scripts/doc-api.mjs`) читає
> роутер `api-dev/src/router.ts` і модулі шляхів `api-dev/src/routes/`. Гейт `check:docs` падає,
> якщо цей файл розійшовся з кодом, тож список застаріти не може.

Кожен шлях належить рівно одній групі доступу, і це визначають **префікси**, а не
сам ендпоїнт: адмінські шляхи мусять бути під `/api/admin/`, `/api/portal/` або
`/api/bot/`, інакше вони проходять повз єдиний адмін-гейт (`docs/PROJECT_RULES.md` §5, §7).
Рецепт нового ендпоїнта — `docs/RECIPES.md`.

## Публічне — без авторизації

| Метод | Шлях | Обробник |
|---|---|---|
| `GET` | `/api/dev/preview-session` | `handlePreviewSession` |
| `ANY` | `/api/messages/media/<…>` | `handleMessageMediaFile` |
| `ANY` | `/api/mydate/analysis/<…>` | `handleAnalysisRead` |
| `POST` | `/api/mydate/analyze` | `handleAnalyze` |
| `POST` | `/api/mydate/compare` | `handleCompare` |
| `POST` | `/api/mydate/dossier` | `handleDossier` |
| `ANY` | `/api/mydate/systems` | `handleSystems` |
| `GET` | `/api/public/ads` | `handlePublicAds` |
| `GET` | `/api/public/redirect` | `handlePublicRedirect` |
| `GET` | `/api/public/research` | `handlePublicResearch` |
| `POST` | `/api/public/shop/orders` | `handlePublicShopOrders` |
| `POST` | `/api/public/shop/orders/quick` | `handlePublicShopQuickOrder` |
| `GET` | `/api/public/shop/products` | `handlePublicShopProducts` |
| `GET` | `/api/public/shops` | `handlePublicShops` |
| `GET` | `/api/public/users` | `handlePublicUsers` |
| `GET` | `/api/public/users/<…>` | `handlePublicUser` |
| `ANY` | `/api/scenario/<…>` | `handleScenario` |
| `ANY` | `/api/screens/<…>` | `handleScreenTexts` |
| `ANY` | `/api/shop/media/<…>` | `handleShopMediaFile` |
| `ANY` | `/health` | `handleHealth` |
| `ANY` | `/health/deep` | `handleDeepHealth` |

## Користувач — підписаний Telegram `initData`

| Метод | Шлях | Обробник |
|---|---|---|
| `ANY` | `/api/analysis-sets` | `handleAnalysisSets` |
| `ANY` | `/api/contacts` | `handleContacts` |
| `POST` | `/api/contacts/link` | `handleContactLink` |
| `ANY` | `/api/favorites` | `handleFavorites` |
| `ANY` | `/api/messages` | `handleMessages` |
| `GET` | `/api/messages/badge` | `handleMessageBadge` |
| `POST` | `/api/messages/clear` | `handleMessageClear` |
| `GET` | `/api/messages/compose` | `handleMessageCompose` |
| `POST` | `/api/messages/delete` | `handleMessageDelete` |
| `POST` | `/api/messages/draft` | `handleMessageDraft` |
| `POST` | `/api/messages/media` | `handleMessageMediaUpload` |
| `POST` | `/api/messages/read` | `handleMessageRead` |
| `POST` | `/api/messages/send` | `handleMessageSend` |
| `ANY` | `/api/messages/thread` | `handleMessageThread` |
| `ANY` | `/api/my-dates` | `handleMyDates` |
| `ANY` | `/api/notes` | `handleNotes` |
| `POST` | `/api/user/about` | `handleUserAbout` |
| `GET` | `/api/user/access` | `handleAccess` |
| `POST` | `/api/user/access-request` | `handleAccessRequest` |
| `ANY` | `/api/user/ads` | `handleUserAds` |
| `ANY` | `/api/user/assessments` | `handleAssessments` |
| `GET` | `/api/user/bot` | `handleBotUsername` |
| `GET` | `/api/user/communities` | `handleCommunitiesCatalog` |
| `POST` | `/api/user/communities/invite` | `handleCommunityInvite` |
| `POST` | `/api/user/communities/join` | `handleCommunityJoin` |
| `ANY` | `/api/user/communities/reviews` | `handleCommunityReviews` |
| `GET` | `/api/user/community` | `handleCommunityHome` |
| `PUT` | `/api/user/community/announcement` | `handleCommunityAnnouncementUpdate` |
| `GET` | `/api/user/community/features` | `handleCommunityFeatures` |
| `PUT` | `/api/user/community/features` | `handleCommunityFeatureUpdate` |
| `POST` | `/api/user/event` | `handleUserEvent` |
| `ANY` | `/api/user/pages` | `handleUserPages` |
| `GET` | `/api/user/profile` | `handleUserProfile` |
| `ANY` | `/api/user/shop/cart` | `handleUserShopCart` |
| `ANY` | `/api/user/shop/media` | `handleUserShopMedia` |
| `ANY` | `/api/user/shop/orders` | `handleUserShopOrders` |
| `ANY` | `/api/user/shop/orders/status` | `handleUserShopOrders` |
| `ANY` | `/api/user/shop/products` | `handleUserShopProducts` |
| `GET` | `/api/user/shop/statuses` | `handleUserShopStatuses` |
| `GET` | `/api/user/tenant` | `handleCurrentTenant` |
| `GET` | `/api/user/tenant/entry` | `handleTenantEntry` |
| `POST` | `/api/user/tenant/join` | `handleTenantJoin` |
| `DELETE` | `/api/user/tenant/leave` | `handleTenantLeave` |
| `GET` | `/api/user/tenant/members` | `handleTenantMembersList` |
| `DELETE` | `/api/user/tenant/members` | `handleTenantMemberRemove` |
| `PUT` | `/api/user/tenant/owner` | `handleTenantOwnerTransfer` |
| `POST` | `/api/user/tenant/tariff` | `handleTenantTariffUpdate` |
| `ANY` | `/api/user/trackers` | `handleTrackers` |
| `ANY` | `/api/user/trackers/entry` | `handleTrackerEntry` |
| `ANY` | `/api/user/trackers/group` | `handleTrackerGroups` |
| `ANY` | `/api/user/trackers/group/trackers` | `handleTrackerGroupClear` |
| `ANY` | `/api/user/trackers/public` | `handleTrackerPublic` |
| `ANY` | `/api/user/trackers/templates` | `handleTrackerTemplates` |
| `POST` | `/api/user/username` | `handleSetPlatformUsername` |
| `POST` | `/api/user/visibility` | `handleUserVisibility` |

## Адмін — cookie `admin_session`

| Метод | Шлях | Обробник |
|---|---|---|
| `GET` | `/api/admin/access-requests` | `handleAccessRequestsList` |
| `POST` | `/api/admin/access-requests` | `handleAccessRequestCreate` |
| `DELETE` | `/api/admin/access-requests` | `handleAccessRequestDelete` |
| `POST` | `/api/admin/access-requests/approve` | `handleAccessRequestApprove` |
| `POST` | `/api/admin/access-requests/reject` | `handleAccessRequestReject` |
| `POST` | `/api/admin/access-requests/update` | `handleAccessRequestUpdate` |
| `GET` | `/api/admin/bot-scenarios` | `handleBotScenariosList` |
| `POST` | `/api/admin/bot-scenarios/create` | `handleBotScenarioCreate` |
| `POST` | `/api/admin/bot-scenarios/read` | `handleBotScenarioRead` |
| `POST` | `/api/admin/bot-scenarios/update` | `handleBotScenarioUpdate` |
| `ANY` | `/api/admin/desk/entry` | `—` |
| `ANY` | `/api/admin/desk/file` | `—` |
| `ANY` | `/api/admin/desk/read` | `—` |
| `ANY` | `/api/admin/desk/thread` | `—` |
| `ANY` | `/api/admin/desk/threads` | `—` |
| `GET` | `/api/admin/events` | `handleEventList` |
| `POST` | `/api/admin/events/delete` | `handleEventCleanup` |
| `GET` | `/api/admin/events/matrix` | `handleEventMatrix` |
| `GET` | `/api/admin/events/places` | `handleEventPlaces` |
| `GET` | `/api/admin/events/projects` | `handleEventProjects` |
| `GET` | `/api/admin/events/summary` | `handleEventSummary` |
| `GET` | `/api/admin/events/users` | `handleEventUsers` |
| `ANY` | `/api/admin/events<…>` | `handleEventSummary` |
| `GET` | `/api/admin/features` | `handleFeaturesList` |
| `POST` | `/api/admin/features` | `handleFeatureUpdate` |
| `ANY` | `/api/admin/kb/docs` | `handleKbDocs` |
| `ANY` | `/api/admin/kb/search` | `handleKbSearch` |
| `ANY` | `/api/admin/kb/tree` | `handleKbTree` |
| `ANY` | `/api/admin/kb/tree/search` | `handleKbTreeSearch` |
| `POST` | `/api/admin/monitoring/collect` | `handleMonitoringCollect` |
| `GET` | `/api/admin/monitoring/summary` | `handleMonitoringSummary` |
| `ANY` | `/api/admin/notes` | `handleAdminNotes` |
| `GET` | `/api/admin/platform-pages` | `handlePlatformPagesList` |
| `POST` | `/api/admin/platform-pages/read` | `handlePlatformPageRead` |
| `POST` | `/api/admin/search/reindex` | `handleSearchReindex` |
| `ANY` | `/api/admin/spending/codes` | `handleSpendingCodes` |
| `ANY` | `/api/admin/spending/documents` | `handleSpendingDocuments` |
| `ANY` | `/api/admin/spending/overview` | `handleSpendingOverview` |
| `ANY` | `/api/admin/spending/recipients` | `handleSpendingRecipients` |
| `ANY` | `/api/admin/spending/refresh` | `—` |
| `ANY` | `/api/admin/spending/sync` | `handleSpendingSync` |
| `ANY` | `/api/admin/spending/transactions` | `handleSpendingTransactions` |
| `ANY` | `/api/admin/spending<…>` | `—` |
| `GET` | `/api/admin/tenants` | `handleTenantsList` |
| `POST` | `/api/admin/tenants` | `handleTenantCreate` |
| `PATCH` | `/api/admin/tenants` | `handleTenantJoinModeUpdate` |
| `GET` | `/api/admin/users/<…>` | `handleUserMessages` |
| `PATCH` | `/api/admin/users/<…>` | `handleEditUserMessage` |
| `DELETE` | `/api/admin/users/<…>` | `handleDeleteUserMessage` |
| `POST` | `/api/admin/users/block` | `handleBlockUser` |
| `POST` | `/api/admin/users/bulk` | `handleBulkUsers` |
| `POST` | `/api/admin/users/delete` | `handleDeleteUser` |
| `GET` | `/api/admin/users/list` | `handleListUsers` |
| `POST` | `/api/admin/users/message` | `handleUserMessage` |
| `POST` | `/api/admin/users/read` | `handleReadUser` |
| `POST` | `/api/admin/users/update` | `handleUpdateUser` |
| `POST` | `/api/bot/delete-webhook` | `handleDeleteWebhook` |
| `GET` | `/api/bot/info` | `handleBotInfo` |
| `POST` | `/api/bot/setup-webhook` | `handleSetupWebhook` |
| `GET` | `/api/bot/webhook-info` | `handleWebhookInfo` |

## Сесія адміна — ставить або знімає cookie

| Метод | Шлях | Обробник |
|---|---|---|
| `ANY` | `/auth/check` | `handleCookieAuthCheck` |
| `POST` | `/auth/login` | `handleLogin` |
| `POST` | `/auth/logout` | `handleLogout` |

Усього шляхів: **139**.

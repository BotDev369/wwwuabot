/**
 * Стан екрана «Повідомлення» — список звернень і дії над ними.
 *
 * **Джерело правди — сервер.** Після створення й правки ми перечитуємо список,
 * а не підставляємо те, що надіслали: сервер обрізає текст по межі, тож «як я
 * надіслав» і «що лежить у базі» — це різні речі, а показувати другу означало б
 * показувати те, чого немає. Видалення — єдина дія, що робиться на місці: рядку
 * більше не існує, тож перечитувати список заради нього не потрібно.
 *
 * @module web-admin-dev/src/features/access-requests/store
 */

import { create } from "zustand";
import type { AccessRequestItem } from "@wwwuabot/shared/access-requests";
import {
  listAccessRequests,
  createAccessRequest,
  updateAccessRequest,
  deleteAccessRequest,
  approveAccessRequest,
  rejectAccessRequest,
} from "../../shared/api/access-requests.api";
import { readListMemory, writeListMemory } from "../../shared/storage/list-memory";

export type AccessRequestsStatus = "idle" | "loading" | "error";

interface AccessRequestsStore {
  items: AccessRequestItem[];
  status: AccessRequestsStatus;
  errorMsg: string | null;
  /** Пошук за іменем, підписом і текстом — фільтр на клієнті, як у «Користувачах». */
  search: string;
  /** «Лише черга»: вирішені рядки не топлять роботу; пам'ять — як у пошуку. */
  onlyPending: boolean;
  load: () => Promise<void>;
  setSearch: (query: string) => void;
  setOnlyPending: (value: boolean) => void;
  create: (userId: number, text: string) => Promise<void>;
  update: (id: number, text: string) => Promise<void>;
  remove: (id: number) => Promise<void>;
  approve: (id: number) => Promise<void>;
  reject: (id: number) => Promise<void>;
}

/** Пам'ять екрана: пошук і перемикач живуть разом, тож пишуться одним ключем. */
const memory = readListMemory("messages", (raw) => ({
  search: typeof raw?.search === "string" ? raw.search : "",
  onlyPending: raw?.onlyPending === true,
}));

export const useAccessRequests = create<AccessRequestsStore>((set, get) => ({
  items: [],
  status: "idle",
  errorMsg: null,
  search: memory.search,
  onlyPending: memory.onlyPending,

  load: async () => {
    set({ status: "loading", errorMsg: null });
    try {
      set({ items: await listAccessRequests(), status: "idle" });
    } catch (e: unknown) {
      set({ status: "error", errorMsg: (e as Error).message });
    }
  },

  setSearch: (query) => {
    writeListMemory("messages", { search: query, onlyPending: get().onlyPending });
    set({ search: query });
  },

  setOnlyPending: (value) => {
    writeListMemory("messages", { search: get().search, onlyPending: value });
    set({ onlyPending: value });
  },

  create: async (userId, text) => {
    await createAccessRequest(userId, text);
    await useAccessRequests.getState().load();
  },

  update: async (id, text) => {
    await updateAccessRequest(id, text);
    await useAccessRequests.getState().load();
  },

  remove: async (id) => {
    await deleteAccessRequest(id);
    set((state) => ({ items: state.items.filter((row) => row.id !== id) }));
  },

  // Підтвердження змінює членство, а не текст: сервер міг додати людину вже
  // членом, тож читаємо список знову, а не вгадуємо рядок.
  approve: async (id) => {
    await approveAccessRequest(id);
    await useAccessRequests.getState().load();
  },

  // Відмова теж прибирає рядок (людина отримує лист у чат), тож список
  // перечитуємо — сервер міг відмовити в самому рядку, і вгадувати не варто.
  reject: async (id) => {
    await rejectAccessRequest(id);
    await useAccessRequests.getState().load();
  },
}));

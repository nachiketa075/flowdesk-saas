import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as usersApi from "@/api/users";

export const usersQueryKey = (page: number) => ["users", page] as const;

export function useUsers(page: number) {
  return useQuery({
    queryKey: usersQueryKey(page),
    queryFn: () => usersApi.listUsers(page),
    placeholderData: (prev) => prev,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: usersApi.createUser,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: usersApi.UpdateUserPayload }) =>
      usersApi.updateUser(userId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: usersApi.deleteUser,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
  });
}

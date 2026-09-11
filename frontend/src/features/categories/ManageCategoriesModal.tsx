import { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { useCategories, useCreateCategory, useDeleteCategory, useUpdateCategory } from "./hooks";
import type { Category } from "@/types/category";

interface ManageCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ManageCategoriesModal({ isOpen, onClose }: ManageCategoriesModalProps) {
  const { hasPermission } = useAuth();
  const { error: toastError } = useToast();
  const { data } = useCategories();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");

  const canManage = hasPermission("categories:create");

  const handleCreate = async () => {
    if (!newName.trim()) return;
    try {
      await createCategory.mutateAsync({ name: newName.trim() });
      setNewName("");
    } catch (error) {
      toastError("Could not create category", getErrorMessage(error));
    }
  };

  const handleSaveEdit = async () => {
    if (!editing || !editName.trim()) return;
    try {
      await updateCategory.mutateAsync({ id: editing.id, payload: { name: editName.trim() } });
      setEditing(null);
    } catch (error) {
      toastError("Could not update category", getErrorMessage(error));
    }
  };

  const handleDelete = async (category: Category) => {
    try {
      await deleteCategory.mutateAsync(category.id);
    } catch (error) {
      toastError("Could not delete category", getErrorMessage(error));
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Manage categories">
      <div className="flex flex-col gap-3">
        {canManage && (
          <div className="flex gap-2">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="New category name"
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            />
            <Button onClick={handleCreate} isLoading={createCategory.isPending}>
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        )}

        <ul className="max-h-72 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
          {(data?.items ?? []).map((category) => (
            <li key={category.id} className="flex items-center justify-between gap-2 px-3 py-2">
              {editing?.id === category.id ? (
                <>
                  <input
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSaveEdit()}
                    className="h-8 flex-1 rounded-md border border-gray-300 px-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                  />
                  <button onClick={handleSaveEdit} className="text-xs font-medium text-brand-600 dark:text-brand-400">
                    Save
                  </button>
                  <button onClick={() => setEditing(null)} className="text-gray-400 hover:text-gray-600">
                    <X className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <span className="text-sm text-gray-800 dark:text-gray-200">{category.name}</span>
                  {canManage && (
                    <div className="flex gap-2 text-gray-400">
                      <button
                        onClick={() => {
                          setEditing(category);
                          setEditName(category.name);
                        }}
                        className="hover:text-gray-600 dark:hover:text-gray-200"
                        aria-label={`Edit ${category.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(category)}
                        className="hover:text-red-600"
                        aria-label={`Delete ${category.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
          {(data?.items ?? []).length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-gray-400">No categories yet</li>
          )}
        </ul>
      </div>
    </Modal>
  );
}

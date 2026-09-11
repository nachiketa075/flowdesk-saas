-- Runs once when the postgres container's data volume is first initialized.
-- Creates a separate database for the test suite so tests never touch dev data.
CREATE DATABASE businessos_test OWNER businessos;

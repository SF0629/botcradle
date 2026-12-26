"""An offline console demo for the manager. No packages or Discord login needed."""
import sys


def main():
    print("READY Echo is running locally.", flush=True)
    print("Sample stderr message. This is expected.", file=sys.stderr, flush=True)
    print("Waiting for Stop...", flush=True)
    # The manager closes the input pipe to request a normal shutdown.
    for line in sys.stdin:
        print(line.rstrip(), flush=True)
    print("Echo stopped.", flush=True)


if __name__ == "__main__":
    main()
